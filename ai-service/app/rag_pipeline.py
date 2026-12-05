"""RAG explanation synthesis pipeline with optional OpenAI-compatible LLM & grounded fallback."""

import logging
import os
import re
from typing import Dict, List

import httpx

from app.rag import get_retriever, hybrid_search

logger = logging.getLogger(__name__)

DISCLAIMER = (
    "Prototype académique de recherche (MedVision X-RAG) : cette explication ne constitue "
    "pas un diagnostic médical et doit être validée par un médecin ou radiologue qualifié."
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


def _strip_chunk_ids(text: str) -> str:
    """Remove internal chunk/document bracket IDs such as [a5_page_20_chunk_2] or [D01]."""
    cleaned = re.sub(r"\s*\[(?:[a-zA-Z0-9_-]+_page_\d+_chunk_\d+|D\d+(?:_p\d+)?)\]", "", text)
    cleaned = re.sub(r"[ \t]{2,}", " ", cleaned)
    cleaned = re.sub(r" \.", ".", cleaned)
    return cleaned.strip()


def _clean_source(source: str) -> str:
    """Return bibliographic source only when it is not a raw PDF filename."""
    s = (source or "").strip()
    if not s or s.lower().endswith(".pdf"):
        return ""
    return s


def _synthesize_grounded_explanation(
    prediction: str,
    confidence: float,
    heatmap_region: str,
    noise_level: str,
    refs: List[Dict],
) -> str:
    """Build a 4-section French explanation strictly grounded in retrieved passages."""
    conf_pct = round(confidence * 100.0, 1)
    pred_upper = prediction.upper()

    if pred_upper == "PNEUMONIA":
        synthese = (
            f"Le modèle de classification IA classe cette radiographie thoracique dans la classe PNEUMONIA "
            f"avec un niveau de confiance estimé à {conf_pct}%."
        )
    else:
        synthese = (
            f"Le modèle de classification IA classe cette radiographie thoracique dans la classe NORMAL "
            f"avec un niveau de confiance estimé à {conf_pct}%."
        )

    combined_text = " ".join((r.get("text") or "").lower() for r in refs)
    categories = {str(r.get("category") or "").lower() for r in refs}
    context_points: List[str] = []

    if pred_upper == "PNEUMONIA" or "consolidation" in combined_text or "opacity" in combined_text or "opacit" in combined_text:
        context_points.append(
            "La littérature radiologique associe les pneumonies infectieuses à la présence d'opacités ou de "
            "consolidations alvéolaires (lobaires ou multifocales), avec des présentations variables selon l'agent "
            "pathogène (bactérien ou viral)."
        )
    else:
        context_points.append(
            "Les références radiologiques rappellent qu'un cliché thoracique normal se caractérise par des champs "
            "pulmonaires clairs et symétriques, sans foyer de consolidation alvéolaire manifeste."
        )

    if any(k in combined_text for k in ("grad-cam", "saliency", "attention", "visualization")) or "machine_learning" in categories or "deep_learning" in categories:
        context_points.append(
            "Les travaux sur l'IA explicable en radiographie thoracique montrent que les cartes d'attribution "
            "(Grad-CAM / ML-Grad-CAM) permettent de localiser les régions de l'image ayant le plus influencé la "
            "décision du réseau de neurones."
        )

    if "pleural" in combined_text or "effusion" in combined_text or "atelectas" in combined_text:
        context_points.append(
            "La documentation clinique souligne également l'existence de diagnostics différentiels pouvant produire "
            "des anomalies radiographiques proches (épanchement pleural, atélectasie ou œdème pulmonaire)."
        )

    contexte = " ".join(context_points)

    interp_parts: List[str] = []
    if heatmap_region:
        interp_parts.append(
            f"La carte d'attribution spatiale (Grad-CAM) situe la zone d'activation principale au niveau « {heatmap_region} ». "
            "Cette information indique les pixels ayant le plus contribué au score du modèle, sans constituer une "
            "segmentation clinique exacte ni confirmer à elle seule une lésion anatomique."
        )
    else:
        interp_parts.append(
            "Les éléments issus de la littérature médicale fournissent un cadre d'interprétation théorique et doivent "
            "être soigneusement distingués des signes réellement visibles sur la radiographie du patient."
        )

    if pred_upper == "PNEUMONIA":
        interp_parts.append(
            "Dans le cadre d'une prédiction PNEUMONIA, les données documentaires orientent la relecture vers la "
            "recherche d'une éventuelle opacité parenchymateuse ou consolidation, dont l'existence réelle doit être "
            "vérifiée visuellement sur le cliché."
        )
    else:
        interp_parts.append(
            "Dans le cadre d'une prédiction NORMAL, l'absence d'anomalie détectée par le modèle doit être confrontée "
            "à l'examen visuel complet des champs pulmonaires et du médiastin par le médecin."
        )
    interpretation = " ".join(interp_parts)

    limites_parts = [
        "Ce résultat provient d'un classifieur binaire (NORMAL / PNEUMONIA) qui ne remplace pas le jugement clinique "
        "et ne permet pas d'exclure d'autres pathologies thoraciques (atélectasie, épanchement pleural, œdème, lésion interstitielle)."
    ]
    if confidence < 0.75:
        limites_parts.append(
            f"Le niveau de confiance modéré ({conf_pct}%) traduit une incertitude notable justifiant une relecture attentive."
        )
    if noise_level and noise_level.lower() != "none":
        limites_parts.append(
            f"Une perturbation d'image (« {noise_level} ») est signalée et peut dégrader la fiabilité de la prédiction."
        )
    limites_parts.append(DISCLAIMER)
    limites = " ".join(limites_parts)

    return (
        f"1. Synthèse générale :\n{synthese}\n\n"
        f"2. Contexte scientifique :\n{contexte}\n\n"
        f"3. Éléments d'interprétation :\n{interpretation}\n\n"
        f"4. Limites et points de vigilance :\n{limites}"
    )


def _strip_intro_filler(text: str) -> str:
    """Remove unwanted conversational preambles such as 'Voici une explication :'."""
    cleaned = text.strip()
    cleaned = re.sub(
        r"^(?:voici\s+(?:une\s+|l['’]\s*)?(?:r[eé]ponse|r[eé]daction|explication|synth[eè]se)[^\n:]*[:\-]?\s*\n*)",
        "",
        cleaned,
        flags=re.IGNORECASE,
    )
    return cleaned.strip()


def _deduplicate_references(refs: List[Dict]) -> List[Dict]:
    """Deduplicate retrieved chunks belonging to the same underlying document."""
    seen = set()
    unique: List[Dict] = []
    for ref in refs:
        doc_id = str(ref.get("document_id") or "").strip().lower()
        title = str(ref.get("title") or "").strip().lower()
        source = _clean_source(ref.get("source") or "").lower()
        key = ("doc", doc_id) if doc_id else ("meta", title, source)
        if key in seen:
            continue
        seen.add(key)
        cleaned_ref = dict(ref)
        cleaned_ref["source"] = _clean_source(ref.get("source") or "")
        unique.append(cleaned_ref)
    return unique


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
    if not (api_key and base_url and model) or not refs:
        return None

    context = "\n\n".join(
        f"Document : {r.get('title') or 'Document scientifique'}\nContenu : {(r.get('text') or '')[:500]}"
        for r in refs[:4]
    )
    prompt = (
        f"Prédiction IA : {prediction} (confiance {confidence * 100:.1f}%).\n"
        f"Zone chaude XAI (Grad-CAM) : {heatmap_region or 'non fournie'}.\n"
        f"Niveau de bruit signalé : {noise_level}.\n\n"
        f"Extraits scientifiques récupérés :\n{context}\n\n"
        "Rédige une explication clinique structurée en français, professionnelle, fluide et compréhensible pour un médecin "
        "(traduis et synthétise en français les concepts des extraits même s'ils sont en anglais ; ne recopie jamais de texte brut en anglais), "
        "organisée EXACTEMENT avec les quatre sections suivantes :\n"
        "1. Synthèse générale :\n"
        "   Présenter le résultat de classification IA, la classe prédite et son niveau de confiance.\n"
        "2. Contexte scientifique :\n"
        "   Expliquer en français clair les informations pertinentes retrouvées dans les documents scientifiques.\n"
        "3. Éléments d'interprétation :\n"
        "   Présenter les éléments scientifiques utiles pour comprendre le résultat, en distinguant clairement les faits "
        "documentaires des observations réellement visibles sur la radiographie.\n"
        "4. Limites et points de vigilance :\n"
        "   Rappeler les limites de la prédiction (classifieur binaire, diagnostics différentiels éventuels, confiance, bruit) "
        "et les éléments nécessitant une vérification visuelle par le médecin.\n\n"
        "Contraintes strictes :\n"
        "- Commence directement par « 1. Synthèse générale : ».\n"
        "- Ne commence jamais par « Voici une réponse », « Voici une rédaction » ou « Voici une explication ».\n"
        "- N'inclus aucun identifiant technique ou nom de chunk entre crochets (ex. [a5_page_20_chunk_2] ou [D01]).\n"
        "- N'invente jamais d'observations radiologiques sur l'image.\n"
        "- Ne présente jamais une information issue d'un document scientifique comme un signe réellement observé sur la radiographie.\n"
        "- N'invente aucune référence, aucun titre et aucune citation bibliographique.\n"
        "- Conserve exactement la classe prédite et le niveau de confiance fournis ci-dessus."
    )

    try:
        resp = httpx.post(
            f"{base_url}/chat/completions",
            headers={"Authorization": f"Bearer {api_key}"},
            json={
                "model": model,
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.1,
                "max_tokens": 480,
            },
            timeout=120.0,
        )
        resp.raise_for_status()
        content = resp.json()["choices"][0]["message"]["content"].strip()
        content = _strip_intro_filler(content)
        content = _strip_chunk_ids(content)
        return content or None
    except Exception:
        logger.exception("Erreur lors de l'appel au LLM Ollama")
        return None


def generate_explanation(payload: Dict) -> Dict:
    """Generate a RAG-grounded clinical explanation and retrieved citations."""
    prediction = str(payload.get("prediction", "NORMAL")).upper()
    confidence = float(payload.get("confidence", 0.5))
    heatmap_region = str(payload.get("heatmap_region", "") or "").strip()
    noise_level = str(payload.get("noise_level", "none") or "none").strip()

    query = _build_query(prediction, confidence, heatmap_region, noise_level)
    refs = hybrid_search(query, top_k=5, mode="hybrid")

    # Ensure core scientific documents are available in references if present
    ref_ids = {r["id"] for r in refs}
    needed_ids = ["D16"]

    if heatmap_region:
        needed_ids.append("D07")
    if confidence < 0.75:
        needed_ids.append("D09")
    if prediction == "PNEUMONIA":
        needed_ids.append("D14")

    missing_ids = [doc_id for doc_id in needed_ids if doc_id not in ref_ids]

    if missing_ids:
        collection = get_retriever()

        for doc_id in missing_ids:
            result = collection.get(
                ids=[doc_id],
                include=["documents", "metadatas"]
            )

            if result["ids"]:
                metadata = result["metadatas"][0] or {}
                refs.append({
                    "id": doc_id,
                    "title": metadata.get("title", doc_id),
                    "source": metadata.get("source") or metadata.get("filename", ""),
                    "document_id": metadata.get("document_id", ""),
                    "category": metadata.get("category", ""),
                    "text": result["documents"][0] or "",
                    "rank": len(refs) + 1,
                    "score": 0.0,
                })
                ref_ids.add(doc_id)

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
    unique_refs = _deduplicate_references(refs)
    return {
        "prediction": prediction,
        "confidence": round(confidence, 4),
        "explanation": explanation,
        "citations": citations,
        "references": unique_refs,
        "mode": mode,
        "disclaimer": DISCLAIMER,
    }
