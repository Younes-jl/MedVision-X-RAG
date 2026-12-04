
"""RAG explanation pipeline using ChromaDB and Ollama."""

import logging
import os
import re
from typing import Dict, List, Optional

import httpx

from app.rag import hybrid_search

logger = logging.getLogger(__name__)

DISCLAIMER = (
    "Prototype académique de recherche MedVision-XRAG : "
    "cette explication ne constitue pas un diagnostic médical "
    "et doit être validée par un médecin ou un radiologue qualifié."
)


# ==========================================
# CONSTRUCTION DE LA REQUETE
# ==========================================

def _build_query(
    prediction: str,
    confidence: float,
    heatmap_region: str,
    noise_level: str
) -> str:

    parts = []

    if prediction == "PNEUMONIA":
        parts.append(
            "pneumonie radiographie thoracique opacité "
            "consolidation pulmonaire signes radiologiques"
        )
    else:
        parts.append(
            "radiographie thoracique normale "
            "champs pulmonaires absence d'opacité"
        )

    if heatmap_region:
        parts.append(
            f"interprétation carte de chaleur Grad-CAM "
            f"localisation {heatmap_region}"
        )

    if confidence < 0.75:
        parts.append(
            "incertitude prédiction confiance calibration modèle"
        )

    if noise_level.lower() != "none":
        parts.append(
            "bruit gaussien flou contraste robustesse "
            "perturbation image radiologique"
        )

    return " ".join(parts)


# ==========================================
# EXTRACTION DES CITATIONS
# ==========================================

def _extract_citations(text: str) -> List[str]:
    """Extraire les identifiants de chunks cités."""

    citations = re.findall(
        r"\[([A-Za-z0-9_-]+)\]",
        text
    )

    return sorted(set(citations))


def _validate_llm_response(
    text: str,
    refs: List[Dict]
) -> bool:
    """Valide les citations et filtre les affirmations médicales risquées."""

    if not text or not refs:
        logger.warning("VALIDATION REJET : texte ou références absents")
        return False

    allowed_ids = {ref["id"] for ref in refs}
    generated_ids = set(_extract_citations(text))

    # Au moins une citation est obligatoire
    if not generated_ids:
        logger.warning("VALIDATION REJET : aucune citation")
        return False

    # Toutes les citations doivent provenir des références récupérées
    if not generated_ids.issubset(allowed_ids):
        logger.warning(
            "VALIDATION REJET : citations non autorisées : %s",
            generated_ids - allowed_ids
        )
        return False

    # Rejeter les réponses manifestement incomplètes
    if not text.strip().endswith((".", "!", "?", "]")):
        logger.warning("VALIDATION REJET : réponse incomplète")
        return False

    lower_text = text.lower()

    # Affirmations médicales interdites
    forbidden_claims = [
        "bonne précision",
        "précision globale",
        "précision élevée",
        "haute précision",
        "zone affectée",
        "région affectée",
        "zone anormale",
        "région anormale",
        "image de haute qualité",
        "bonne qualité des données",
        "suggère une image",
        "faible niveau de bruit",
        "ce qui suggère",
        "ce qui indique une",
        "ce qui pourrait être lié",
        "mesure la gravité",
        "interpréter la gravité",
        "gravité de l'infection",
        "infection plus sévère",
        "heatmap plus intense",
        "détecte une infection",
        "région infectieuse",
        "diagnostic confirmé",
        "probabilité clinique",
        "confirme la pneumonie",
        "bonne précision de prédiction",
        "zone de lésion",
        "lésion ou de consolidation",
        "consolidation pulmonaire",
        "indique une lésion",
        "correspond à une lésion",
        "confirme une pneumonie",
        "la zone grad-cam indique une consolidation",
        "la zone grad-cam détecte une consolidation",
    ]

    if any(claim in lower_text for claim in forbidden_claims):
        logger.warning(
            "VALIDATION REJET : affirmation interdite détectée"
        )
        return False

    # Rejeter uniquement les affirmations positives
    # qui déduisent une qualité diagnostique du bruit.
    unsafe_noise_claims = [
        "le bruit indique une bonne qualité",
        "le bruit suggère une bonne qualité",
        "le bruit indique une image de haute qualité",
        "le faible bruit garantit la qualité",
        "le faible niveau de bruit garantit",
        "le bruit confirme la qualité diagnostique",
    ]

    if any(claim in lower_text for claim in unsafe_noise_claims):
        logger.warning(
            "VALIDATION REJET : affirmation bruit/qualité diagnostique détectée"
        )
        return False

    # Vérification des phrases et de leurs citations
    sentences = re.split(r"(?<=[.!?])\s+", text.strip())

    for sentence in sentences:
        sentence = sentence.strip()

        if not sentence:
            continue

        # Une phrase scientifique doit comporter une citation
        if _extract_citations(sentence):
            continue

        sentence_lower = sentence.lower()

        # Informations directement issues de l'application
        model_metadata = any(term in sentence_lower for term in [
            "confiance du modèle",
            "confiance modèle",
            "prédiction ia",
            "classe prédite",
            "le modèle classe",
            "classe cette radiographie",
            "niveau de bruit",
            "bruit est",
            "modèle utilisé",
        ])

        # Descriptions techniques de Grad-CAM
        xai_description = (
            "grad-cam" in sentence_lower
            and any(term in sentence_lower for term in [
                "contribution du modèle",
                "décision du modèle",
                "segmentation clinique",
                "région de l'image",
                "régions de l'image",
                "coin inférieur",
                "coin supérieur",
                "partie inférieure",
                "partie supérieure",
                "contribution la plus importante",
                "partie inférieure droite",
                "partie supérieure droite",
                "partie inférieure gauche",
                "partie supérieure gauche",
                "localisée dans",
                "située dans",
            ])
        )

        # Précautions médicales générales
        medical_caution = any(term in sentence_lower for term in [
            "ne constitue pas un diagnostic médical",
            "doit être confirmée par un professionnel",
            "doit être validée par un médecin",
            "doit être validée par un radiologue",
            "professionnel de la santé",
        ])

        if not (
            model_metadata
            or xai_description
            or medical_caution
        ):
            logger.warning(
                "VALIDATION REJET : phrase non autorisée : %s",
                sentence
            )
            return False

    return True


# ==========================================
# GENERATION DE SECOURS
# ==========================================

def _synthesize_grounded_explanation(
    prediction: str,
    confidence: float,
    heatmap_region: str,
    noise_level: str,
    refs: List[Dict]
) -> str:

    conf_pct = round(confidence * 100, 1)

    if not refs:
        return (
            "Aucun passage scientifique pertinent n'a été récupéré. "
            "Une explication fondée sur le corpus ne peut donc pas être générée. "
            + DISCLAIMER
        )

    primary_id = refs[0]["id"]

    if prediction == "PNEUMONIA":
        explanation = (
            f"Le modèle classe cette radiographie dans la catégorie "
            f"PNEUMONIA avec une confiance de {conf_pct}%. "
            f"Les passages scientifiques récupérés apportent un contexte "
            f"sur la pneumonie et son analyse radiologique [{primary_id}]. "
        )
    else:
        explanation = (
            f"Le modèle classe cette radiographie dans la catégorie "
            f"NORMAL avec une confiance de {conf_pct}%. "
            f"Les passages scientifiques récupérés apportent un contexte "
            f"sur l'analyse des radiographies thoraciques [{primary_id}]. "
        )

    if heatmap_region:
        explanation += (
            f"La zone d'activation signalée par le module XAI est : "
            f"{heatmap_region}. Cette localisation représente une "
            f"contribution à la décision du modèle et ne constitue pas "
            f"une segmentation clinique de lésion. "
        )

    if confidence < 0.75:
        explanation += (
            "La confiance indiquée est relativement faible. "
            "Cette prédiction doit être interprétée avec prudence. "
        )

    if noise_level.lower() != "none":
        explanation += (
            f"Un niveau de perturbation de l'image est signalé : "
            f"{noise_level}. Il peut affecter la qualité de l'analyse. "
        )

    explanation += DISCLAIMER

    return explanation


# ==========================================
# APPEL DU LLM
# ==========================================

def _call_optional_llm(
    prediction: str,
    confidence: float,
    heatmap_region: str,
    noise_level: str,
    refs: List[Dict]
) -> Optional[str]:

    provider = os.getenv(
        "LLM_PROVIDER", "ollama"
    ).strip().lower()

    api_key = os.getenv(
        "LLM_API_KEY", ""
    ).strip()

    base_url = os.getenv(
        "LLM_BASE_URL", ""
    ).strip().rstrip("/")

    model = os.getenv(
        "LLM_MODEL", ""
    ).strip()

    if not base_url or not model:
        logger.warning("Configuration LLM incomplète.")
        return None

    if not refs:
        logger.warning("Aucun passage scientifique récupéré.")
        return None

    if provider != "ollama" and not api_key:
        logger.warning("Clé API LLM absente.")
        return None

    context_parts = []

    for ref in refs:
        context_parts.append(
            f"""
Référence : [{ref['id']}]
Document : {ref.get('title', '')}
Fichier : {ref.get('source', '')}
Page : {ref.get('page_number', '')}
Catégorie : {ref.get('category', '')}

Contenu scientifique :
{ref.get('text', '')}
"""
        )

    context = "\n".join(context_parts)

    allowed_ids = ", ".join(
        f"[{ref['id']}]"
        for ref in refs
    )

    system_prompt = """
Tu es un assistant de synthèse scientifique pour un prototype
académique de recherche en radiologie thoracique.

TON RÔLE :
Produire une explication courte et prudente en distinguant :
1. Les résultats numériques fournis par le modèle IA.
2. Les informations scientifiques présentes dans les documents.
3. Les informations techniques fournies par le module XAI.

RÈGLES OBLIGATOIRES :

PRÉDICTION IA :
- Reprends la classe prédite et la confiance exactement
  comme elles sont fournies.
- La confiance n'est ni une précision, ni une probabilité
  clinique, ni une garantie de fiabilité.

GRAD-CAM :
- Décris uniquement la contribution des régions de l'image
  à la décision du modèle.
- Ne présente jamais une région Grad-CAM comme une infection,
  une lésion, une consolidation ou une anomalie confirmée.
- Ne déduis jamais la localisation réelle d'une maladie
  ou sa gravité à partir de Grad-CAM.
- Grad-CAM ne constitue pas une segmentation clinique.

BRUIT :
- Le niveau de bruit est une information technique.
- Ne déduis pas la qualité diagnostique de l'image
  à partir de cette seule valeur.

DOCUMENTATION SCIENTIFIQUE :
- Utilise exclusivement les passages fournis.
- Chaque affirmation scientifique doit être explicitement
  soutenue par le passage cité.
- Utilise uniquement les identifiants autorisés.
- N'invente aucune référence.
- Une citation ne justifie pas automatiquement une affirmation.
- Si les documents ne permettent pas de soutenir une information,
  indique simplement que les passages récupérés ne permettent
  pas de la confirmer.

FORMAT :
- Réponds uniquement en français.
- Produis 3 à 4 phrases concises.
- Chaque affirmation scientifique doit être accompagnée
  de sa référence exacte entre crochets.
- N'ajoute aucune information médicale non justifiée.
- Termine par une phrase de prudence médicale.
- N'affiche aucun raisonnement interne.

INTERDICTIONS :
- Ne donne aucun diagnostic médical.
- Ne confirme ni n'infirme la prédiction du modèle.
- Ne mesure pas la gravité d'une maladie.
- Ne transforme pas une carte Grad-CAM en constat clinique.
- Ne présente pas la confiance comme une mesure de précision.
"""


    user_prompt = f"""
CONTEXTE DE LA PRÉDICTION IA

Classe prédite : {prediction}
Confiance du modèle : {confidence * 100:.1f} %
Zone Grad-CAM : {heatmap_region or "Non fournie"}
Niveau de bruit : {noise_level}

DOCUMENTATION SCIENTIFIQUE RÉCUPÉRÉE DE CHROMADB

{context}

RÉFÉRENCES AUTORISÉES :
{allowed_ids}

RÈGLE DE CITATION OBLIGATOIRE :
- Chaque affirmation issue des documents scientifiques doit être suivie immédiatement d'une citation.
- Utilise exclusivement les identifiants présents dans la liste REFERENCES AUTORISEES.
- Le format obligatoire est exactement : [identifiant_du_chunk]
- Tu dois inclure au moins une citation dans ta réponse.
- N'écris jamais « Selon les documents scientifiques » sans ajouter une citation.
- Si les documents récupérés ne permettent pas de soutenir une affirmation, ne l'invente pas.
- Ne relie jamais directement une zone Grad-CAM à une lésion ou à une localisation clinique.

CONSIGNES OBLIGATOIRES :

1. Présente la classe prédite et la confiance comme des
   résultats du modèle, jamais comme un diagnostic médical.

2. La confiance du modèle n'est ni une précision
   diagnostique ni une probabilité clinique.

3. Grad-CAM représente une contribution du modèle
   à sa prédiction. Ce n'est pas une segmentation
   clinique et ne permet pas de localiser avec certitude
   une lésion.

4. Le niveau de bruit est une mesure technique.
   Ne déduis jamais de cette valeur la qualité diagnostique,
   la gravité ou la fiabilité de la radiographie.

5. N'invente aucune information sur l'image.

6. Toute phrase qui présente une information issue des
   documents scientifiques DOIT obligatoirement contenir
   une citation à la fin.

7. Une phrase scientifique sans citation est interdite,
   même si elle commence par "les documents suggèrent"
   ou "selon les documents".

8. Utilise uniquement les identifiants exacts de
   RÉFÉRENCES AUTORISÉES.

9. Si aucune information scientifique pertinente ne
   peut être citée, indique simplement que les documents
   récupérés ne permettent pas d'apporter un contexte
   scientifique pertinent.

10. N'invente aucune référence.

FORMAT ATTENDU :

- Réponds en français.
- Produis 3 à 5 phrases concises.
- Les informations issues directement des métadonnées
  ne nécessitent pas de citation.
- Chaque affirmation scientifique issue des documents
  doit comporter une citation exacte.
- Place chaque citation à la fin de sa phrase.
- Ne répète pas inutilement les mêmes précautions.
- Termine par une précaution médicale indiquant que
  cette prédiction ne constitue pas un diagnostic.

IMPORTANT :

Ne transforme jamais une mesure technique en conclusion
médicale ou en affirmation sur la qualité diagnostique.

Réponds uniquement avec l'explication finale.
"""

    if provider == "ollama":
        endpoint = f"{base_url}/api/chat"
        headers = {}
        request_body = {
            "model": model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "stream": False,
            "think": False,
            "options": {
                "temperature": 0.1,
                "num_predict": 250,
            },
        }
    else:
        endpoint = f"{base_url}/chat/completions"
        headers = {"Authorization": f"Bearer {api_key}"}
        request_body = {
            "model": model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": 0.1,
            "max_tokens": 250,
        }

    try:
        response = httpx.post(
            endpoint,
            json=request_body,
            headers=headers,
            timeout=240.0,
        )
        response.raise_for_status()
        response_body = response.json()

        if provider == "ollama":
            content = response_body["message"]["content"]
        else:
            content = response_body["choices"][0]["message"]["content"]

        content = content.strip()
        logger.warning("REPONSE BRUTE LLAMA : %r", content[:3000])
        return content or None
    except (
        httpx.HTTPError,
        KeyError,
        TypeError,
        ValueError,
    ) as exc:
        logger.warning(
            "LLM %s indisponible : %s",
            provider,
            exc,
        )
        return None


# ==========================================
# PIPELINE PRINCIPAL
# ==========================================

def generate_explanation(payload: Dict) -> Dict:

    prediction = str(
        payload.get("prediction", "NORMAL")
    ).upper()

    confidence = float(
        payload.get("confidence", 0.5)
    )

    heatmap_region = str(
        payload.get("heatmap_region", "") or ""
    ).strip()

    noise_level = str(
        payload.get("noise_level", "none") or "none"
    ).strip()

    # 1. Construire la requête
    query = _build_query(
        prediction,
        confidence,
        heatmap_region,
        noise_level
    )

    # 2. Récupérer les passages depuis ChromaDB
    refs = hybrid_search(
        query,
        top_k=2,
        mode="semantic"
    )

    logger.warning(
        "REFERENCES AUTORISEES POUR CETTE REQUETE : %s",
        [ref["id"] for ref in refs]
    )

    # 3. Générer une explication avec le LLM
    llm_text = _call_optional_llm(
        prediction,
        confidence,
        heatmap_region,
        noise_level,
        refs
    )

    # 4. Vérifier les références produites par le LLM
    mode = "grounded_template"

    if llm_text:

        if _validate_llm_response(llm_text, refs):
            explanation = llm_text
            mode = "llm_rag"

        else:
            logger.warning(
                "Réponse LLM rejetée par la validation scientifique."
            )

            explanation = _synthesize_grounded_explanation(
                prediction,
                confidence,
                heatmap_region,
                noise_level,
                refs
            )

    else:

        # 5. Solution de secours
        explanation = _synthesize_grounded_explanation(
            prediction,
            confidence,
            heatmap_region,
            noise_level,
            refs
        )

    # 6. Construire les citations vérifiées
    citations = [
        citation
        for citation in _extract_citations(explanation)
        if citation in {ref["id"] for ref in refs}
    ]

    # 7. Réponse finale
    return {
        "prediction": prediction,
        "confidence": round(confidence, 4),
        "explanation": explanation,
        "citations": citations,
        "references": refs,
        "mode": mode,
        "disclaimer": DISCLAIMER
    }
