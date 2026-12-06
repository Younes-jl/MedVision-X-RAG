"""Claim-level NLI & consistency verifier for RAG clinical explanations."""

import os
import re
import unicodedata
from typing import Dict, List, Optional, Tuple

USE_NLI_MODEL = os.getenv("USE_NLI_MODEL", "false").lower() == "true"
NLI_MODEL_NAME = os.getenv("NLI_MODEL_NAME", "cross-encoder/nli-deberta-v3-small")

_NLI_CROSS_ENCODER = None
_NLI_LOAD_ATTEMPTED = False

_DISCLAIMER_HINTS = {"prototype", "academique", "recherche", "dispositif", "medecin", "radiologue", "diagnostic"}
_NORMAL_POLARITY_HINTS = {"normal", "clairs", "symetriques", "sans foyer", "absence d opacite"}
_PNEUMONIA_POLARITY_HINTS = {"pneumonie", "consolidation", "opacite alveolaire", "bronchogramme"}


def _get_nli_model():
    global _NLI_CROSS_ENCODER, _NLI_LOAD_ATTEMPTED
    if not USE_NLI_MODEL:
        return None
    if _NLI_LOAD_ATTEMPTED:
        return _NLI_CROSS_ENCODER
    _NLI_LOAD_ATTEMPTED = True
    try:
        from sentence_transformers import CrossEncoder

        _NLI_CROSS_ENCODER = CrossEncoder(NLI_MODEL_NAME)
    except Exception:
        _NLI_CROSS_ENCODER = None
    return _NLI_CROSS_ENCODER


def _split_claims(explanation: str) -> List[str]:
    raw = re.split(r"(?<=[.!?])\s+", (explanation or "").strip())
    return [s.strip() for s in raw if len(s.strip()) >= 8]


def _build_reference_lookup(references: List) -> Dict[str, str]:
    lookup: Dict[str, str] = {}

    for item in references or []:
        if isinstance(item, dict):
            doc_id = str(item.get("id", "")).strip()
            text = str(item.get("text", "")).strip()
            title = str(item.get("title", "")).strip()
            if doc_id and text:
                lookup[doc_id] = f"{title}. {text}" if title else text
        elif isinstance(item, str) and item.strip():
            idx = len(lookup) + 1
            lookup[f"REF{idx}"] = item.strip()
    return lookup


def _tokenize(text: str) -> List[str]:
    norm = unicodedata.normalize("NFKD", (text or "").lower())
    ascii_text = "".join(ch for ch in norm if not unicodedata.combining(ch))
    return re.findall(r"[a-z0-9]{2,}", ascii_text)


def _ascii_lower(text: str) -> str:
    norm = unicodedata.normalize("NFKD", text.lower())
    return "".join(ch for ch in norm if not unicodedata.combining(ch))


def _extract_claim_citations(claim: str) -> List[str]:
    found: List[str] = []
    for bracket in re.findall(r"\[([^\]]+)\]", claim):
        for cid in re.findall(r"\b(D\d+)(?:_p\d+)?\b", bracket):
            if cid not in found:
                found.append(cid)
    return found


def _numeric_contradiction(claim: str, prediction: str, confidence: float) -> Optional[str]:
    low = _ascii_lower(claim)
    pred_upper = prediction.upper()

    # Check quoted percentage vs actual model confidence
    pct_matches = re.findall(r"(\d+(?:[.,]\d+)?)\s*%", low)
    expected_pct = confidence * 100.0
    for m in pct_matches:
        val = float(m.replace(",", "."))
        if abs(val - expected_pct) > 5.0 and val <= 100.0:
            return f"Confiance citée ({val}%) incohérente avec le score réel ({expected_pct:.1f}%)"

    # Check direct prediction polarity inversion (ignore negation/disclaimer context)
    is_differential_or_disclaimer = any(
        kw in low for kw in ("differentiel", "prototype", "ne constitue", "possible", "binaire")
    )
    if not is_differential_or_disclaimer:
        if pred_upper == "NORMAL" and ("pneumonie" in low or "consolidation alveolaire" in low) and (
            "prouve" in low or "predit une" in low or "suspicion de pneumonie" in low or "confirme une pneumonie" in low
        ):
            return "Affirmation de pneumonie incompatible avec la prédiction NORMAL"
        if pred_upper == "PNEUMONIA" and ("classe ce cliche comme normal" in low or "aucune anomalie" in low):
            return "Affirmation de normalité incompatible avec la prédiction PNEUMONIA"

    return None


def _lexical_support(claim: str, premise: str) -> float:
    claim_tokens = set(_tokenize(claim))
    premise_tokens = set(_tokenize(premise))
    if not claim_tokens or not premise_tokens:
        return 0.0
    # Ignore pure metadata tokens like numbers/model labels when evaluating domain overlap
    domain_claim = {t for t in claim_tokens if not t.isdigit() and not re.match(r"^d\d+$", t)}
    if not domain_claim:
        return 0.0
    overlap = len(domain_claim & premise_tokens)
    return overlap / len(domain_claim)


def _score_with_nli(model, claim: str, premise: str) -> Tuple[str, float]:
    # DeBERTa NLI CrossEncoder logits typically map: 0=contradiction, 1=entailment, 2=neutral
    scores = model.predict([(premise, claim)])[0]
    label_idx = int(max(range(len(scores)), key=lambda i: scores[i]))
    exp_s = [float(pow(2.718281828, s)) for s in scores]
    probs = [v / sum(exp_s) for v in exp_s]
    if label_idx == 0 and probs[0] >= 0.55:
        return "CONTRADICTED", probs[0]
    if label_idx == 1 or probs[1] >= 0.45:
        return "ENTAILED", probs[1]
    return "NEUTRAL", probs[2] if len(probs) > 2 else max(probs)


def verify_explanation(payload: Dict) -> Dict:
    """Verify claim faithfulness and numeric/clinical consistency against RAG references."""
    explanation = str(payload.get("explanation", "") or "")
    references = payload.get("references", []) or []
    prediction = str(payload.get("prediction", "")).upper()
    confidence = float(payload.get("confidence", 0.0))

    claims = _split_claims(explanation)
    ref_lookup = _build_reference_lookup(references)
    nli_model = _get_nli_model()

    claim_results: List[Dict] = []
    entailed = 0
    contradicted = 0

    for claim in claims:
        reason = _numeric_contradiction(claim, prediction, confidence)
        citations = _extract_claim_citations(claim)
        unknown_citations = [cid for cid in citations if cid not in ref_lookup]

        if reason is not None:
            contradicted += 1
            claim_results.append({
                "claim": claim,
                "verdict": "CONTRADICTED",
                "citations": citations,
                "support_score": 0.0,
                "reason": reason,
            })
            continue

        if unknown_citations:
            claim_results.append({
                "claim": claim,
                "verdict": "NEUTRAL",
                "citations": citations,
                "support_score": 0.0,
                "reason": f"Citation(s) inconnue(s) : {', '.join(unknown_citations)}",
            })
            continue

        candidate_premises = (
            [" ".join(ref_lookup[cid] for cid in citations)]
            if citations
            else list(ref_lookup.values())
        )

        best_score = 0.0
        best_verdict = "NEUTRAL"
        for premise in candidate_premises:
            if nli_model is not None:
                verdict, score = _score_with_nli(nli_model, claim, premise)
            else:
                score = _lexical_support(claim, premise)
                verdict = "ENTAILED" if score >= 0.18 else "NEUTRAL"

            if verdict == "CONTRADICTED":
                best_verdict = "CONTRADICTED"
                best_score = score
                break
            if score > best_score:
                best_score = score
                best_verdict = verdict

        if best_verdict == "ENTAILED":
            entailed += 1
        elif best_verdict == "CONTRADICTED":
            contradicted += 1

        claim_results.append({
            "claim": claim,
            "verdict": best_verdict,
            "citations": citations,
            "support_score": round(float(best_score), 4),
            "reason": "",
        })

    total = len(claim_results)
    supported_ratio = round(entailed / total, 4) if total > 0 else 0.0

    if contradicted > 0:
        status = "CONTRADICTED"
    elif total > 0 and supported_ratio >= 0.75:
        status = "VERIFIED"
    elif entailed > 0:
        status = "PARTIAL"
    else:
        status = "UNSUPPORTED"

    return {
        "verification_status": status,
        "supported_claims": entailed,
        "contradicted_claims": contradicted,
        "total_claims": total,
        "faithfulness_score": supported_ratio,
        "nli_backend": "cross_encoder" if nli_model is not None else "deterministic_grounding",
        "claims": claim_results,
    }
