"""RAG explanation synthesis pipeline with optional OpenAI-compatible LLM & grounded fallback."""

import os
import re
from typing import Dict, List

import httpx

from app.rag import get_retriever, hybrid_search

DISCLAIMER = (
    "Prototype académique de recherche (MedVision X-RAG) : cette explication ne constitue "
    "pas un diagnostic médical et doit être validée par un médecin ou radiologue qualifié [D16]."
)


def _build_query(prediction: str, confidence: float, heatmap_region: str, noise_level: str) -> str:
    parts = []
    if prediction.upper() == "PNEUMONIA":
        parts.append("pneumonie opacité consolidation alvéolaire diagnostic différentiel")
    else:
        parts.append("radiographie thoracique normale champs pulmonaires clairs")

    if heatmap_region:
        parts.append(f"région {heatmap_region} Grad-CAM Attention Rollout")

    if confidence < 0.75:
        parts.append("calibration incertitude confiance modérée")

    if noise_level and noise_level.lower() != "none":
        parts.append("bruit gaussien flou contraste robustesse artefact")

    return " ".join(parts)


def _extract_citations(text: str) -> List[str]:
    return sorted(set(re.findall(r"\[(D\d+)(?:_p\d+)?\]", text)))


def _synthesize_grounded_explanation(
    prediction: str,
    confidence: float,
    heatmap_region: str,
    noise_level: str,
    refs: List[Dict],
) -> str:
    """Build a clinically structured French explanation strictly grounded in retrieved passages."""
    ref_ids = {r["id"]: r for r in refs}
    conf_pct = round(confidence * 100.0, 1)
    pred_upper = prediction.upper()

    sentences: List[str] = []
    if pred_upper == "PNEUMONIA":
        primary_id = "D01" if "D01" in ref_ids else refs[0]["id"]
        sentences.append(
            f"Le modèle prédit une suspicion de PNEUMONIE avec une confiance de {conf_pct}%, "
            f"compatible avec la recherche d'une opacité ou consolidation alvéolaire parenchymateuse [{primary_id}]."
        )
    else:
        primary_id = "D03" if "D03" in ref_ids else refs[0]["id"]
        sentences.append(
            f"Le modèle classe ce cliché comme NORMAL avec une confiance de {conf_pct}%, "
            f"en l'absence d'opacité alvéolaire focalisée manifeste dans les champs pulmonaires [{primary_id}]."
        )

    if heatmap_region:
        anatomy_id = next((r["id"] for r in refs if r["category"] == "anatomy"), refs[0]["id"])
        xai_id = next((r["id"] for r in refs if r["category"] == "xai"), "D07")
        cites = f"[{anatomy_id}, {xai_id}]" if anatomy_id != xai_id else f"[{anatomy_id}]"
        sentences.append(
            f"La carte d'attribution spatiale situe le maximum d'activation dans la zone « {heatmap_region} », "
            f"indiquant les zones spatiales ayant le plus contribué à la décision du modèle sans valoir "
            f"segmentation clinique exacte des lésions {cites}."
        )

    if confidence < 0.75:
        cal_id = "D09" if "D09" in ref_ids else refs[-1]["id"]
        sentences.append(
            f"Ce niveau de confiance modéré ({conf_pct}%) traduit une incertitude notable et nécessite une "
            f"relecture radiologique attentive [{cal_id}]."
        )

    if noise_level and noise_level.lower() != "none":
        noise_id = next((r["id"] for r in refs if r["category"] == "robustness"), refs[-1]["id"])
        sentences.append(
            f"Un niveau de perturbation '{noise_level}' étant signalé, les hautes fréquences texturales peuvent "
            f"être dégradées et altérer la prédiction ou la localisation [{noise_id}]."
        )

    if pred_upper == "PNEUMONIA" and "D14" in ref_ids:
        sentences.append(
            "D'autres diagnostics différentiels (atélectasie, épanchement pleural ou œdème) restent possibles "
            "pour une opacité pulmonaire sur un classifieur binaire [D14]."
        )

    sentences.append(DISCLAIMER)
    return " ".join(sentences)


def _call_optional_llm(
    prediction: str,
    confidence: float,
    heatmap_region: str,
    noise_level: str,
    refs: List[Dict],
) -> str | None:
    api_key = os.getenv("LLM_API_KEY", "").strip()
    base_url = os.getenv("LLM_BASE_URL", "").strip().rstrip("/")
    model = os.getenv("LLM_MODEL", "").strip()
    if not (api_key and base_url and model):
        return None

    context = "\n".join(f"[{r['id']}] {r['title']} : {r['text']}" for r in refs)
    prompt = (
        f"Prédiction IA : {prediction} (confiance {confidence * 100:.1f}%).\n"
        f"Zone chaude XAI : {heatmap_region or 'non fournie'}.\n"
        f"Niveau de bruit : {noise_level}.\n\n"
        f"Passages de référence :\n{context}\n\n"
        "Rédige 3 à 4 phrases cliniques concises en français expliquant ce résultat uniquement "
        "à partir des passages ci-dessus, en citant les identifiants [Dxx] utilisés et en rappelant "
        "qu'il s'agit d'un prototype académique nécessitant validation médicale [D16]."
    )

    try:
        resp = httpx.post(
            f"{base_url}/chat/completions",
            headers={"Authorization": f"Bearer {api_key}"},
            json={
                "model": model,
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.2,
                "max_tokens": 350,
            },
            timeout=15.0,
        )
        resp.raise_for_status()
        content = resp.json()["choices"][0]["message"]["content"].strip()
        return content or None
    except Exception:
        return None


def generate_explanation(payload: Dict) -> Dict:
    """Generate a RAG-grounded clinical explanation and retrieved citations."""
    prediction = str(payload.get("prediction", "NORMAL")).upper()
    confidence = float(payload.get("confidence", 0.5))
    heatmap_region = str(payload.get("heatmap_region", "") or "").strip()
    noise_level = str(payload.get("noise_level", "none") or "none").strip()

    query = _build_query(prediction, confidence, heatmap_region, noise_level)
    refs = hybrid_search(query, top_k=6, mode="hybrid")

    # Ensure core differential / disclaimer docs are available in references if cited
    retriever = get_retriever()
    ref_ids = {r["id"] for r in refs}
    needed_ids = ["D16"]
    if heatmap_region:
        needed_ids.append("D07")
    if confidence < 0.75:
        needed_ids.append("D09")
    if prediction == "PNEUMONIA":
        needed_ids.append("D14")
    for doc in retriever.documents:
        if doc["id"] in needed_ids and doc["id"] not in ref_ids:
            refs.append({
                "id": doc["id"],
                "title": doc["title"],
                "source": doc["source"],
                "category": doc["category"],
                "text": doc["text"],
                "rank": len(refs) + 1,
                "score": 0.0,
            })
            ref_ids.add(doc["id"])

    llm_text = _call_optional_llm(prediction, confidence, heatmap_region, noise_level, refs)
    if llm_text:
        explanation = llm_text
        mode = "llm_rag"
    else:
        explanation = _synthesize_grounded_explanation(
            prediction, confidence, heatmap_region, noise_level, refs
        )
        mode = "grounded_template"

    citations = _extract_citations(explanation)
    return {
        "prediction": prediction,
        "confidence": round(confidence, 4),
        "explanation": explanation,
        "citations": citations,
        "references": refs,
        "mode": mode,
        "disclaimer": DISCLAIMER,
    }
