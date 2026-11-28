"""Hybrid RAG retrieval evaluation script (BM25 vs Semantic vs Hybrid RRF) & NLI sanity check.

Computes Precision@K, Recall@K, MRR, and nDCG@K (default K=5) across benchmark queries
and saves summary CSV + bar plot under ``ai/artifacts/eval_rag/``.
"""

import json
import math
import os
import sys
from pathlib import Path
from typing import Dict, List, Set

import matplotlib.pyplot as plt
import pandas as pd

REPO_ROOT = Path(__file__).resolve().parents[2]
AI_DIR = REPO_ROOT / "ai"
AI_SERVICE_DIR = REPO_ROOT / "ai-service"
for p in (str(AI_DIR), str(AI_SERVICE_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.rag import HybridMedicalRetriever  # noqa: E402
from app.rag_pipeline import generate_explanation  # noqa: E402
from app.verifier import verify_explanation  # noqa: E402

QUERIES_PATH = Path(os.getenv("RAG_QUERIES_PATH", str(AI_DIR / "src" / "rag" / "eval_queries.json")))
REPORT_DIR = Path(os.getenv("RAG_REPORT_DIR", str(AI_DIR / "artifacts" / "eval_rag")))
TOP_K = int(os.getenv("RAG_TOP_K", "5"))


def precision_at_k(retrieved: List[str], relevant: Set[str], k: int) -> float:
    hits = sum(1 for doc_id in retrieved[:k] if doc_id in relevant)
    return hits / max(k, 1)


def recall_at_k(retrieved: List[str], relevant: Set[str], k: int) -> float:
    if not relevant:
        return 0.0
    hits = sum(1 for doc_id in retrieved[:k] if doc_id in relevant)
    return hits / len(relevant)


def reciprocal_rank(retrieved: List[str], relevant: Set[str]) -> float:
    for rank, doc_id in enumerate(retrieved, start=1):
        if doc_id in relevant:
            return 1.0 / rank
    return 0.0


def ndcg_at_k(retrieved: List[str], relevant: Set[str], k: int) -> float:
    if not relevant:
        return 0.0
    dcg = 0.0
    for idx, doc_id in enumerate(retrieved[:k], start=1):
        if doc_id in relevant:
            dcg += 1.0 / math.log2(idx + 1)
    ideal_hits = min(len(relevant), k)
    idcg = sum(1.0 / math.log2(idx + 1) for idx in range(1, ideal_hits + 1))
    return dcg / idcg if idcg > 0 else 0.0


def evaluate_retrieval(k: int = TOP_K) -> pd.DataFrame:
    """Evaluate bm25, semantic, and hybrid retrieval modes on benchmark queries."""
    retriever = HybridMedicalRetriever()
    with open(QUERIES_PATH, "r", encoding="utf-8") as handle:
        queries = json.load(handle)

    rows: List[Dict] = []
    for mode in ("bm25", "semantic", "hybrid"):
        p_scores, r_scores, mrr_scores, ndcg_scores = [], [], [], []
        for q in queries:
            res = retriever.search(q["query"], top_k=k, mode=mode)
            ret_ids = [item["id"] for item in res]
            rel_ids = set(q["relevant_ids"])
            p_scores.append(precision_at_k(ret_ids, rel_ids, k))
            r_scores.append(recall_at_k(ret_ids, rel_ids, k))
            mrr_scores.append(reciprocal_rank(ret_ids, rel_ids))
            ndcg_scores.append(ndcg_at_k(ret_ids, rel_ids, k))

        n = max(len(queries), 1)
        rows.append({
            "mode": mode,
            f"precision@{k}": round(sum(p_scores) / n, 4),
            f"recall@{k}": round(sum(r_scores) / n, 4),
            "mrr": round(sum(mrr_scores) / n, 4),
            f"ndcg@{k}": round(sum(ndcg_scores) / n, 4),
        })

    return pd.DataFrame(rows)


def main():
    REPORT_DIR.mkdir(parents=True, exist_ok=True)
    df = evaluate_retrieval(TOP_K)
    df.to_csv(REPORT_DIR / "rag_metrics.csv", index=False)

    print(f"=== RAG RETRIEVAL BENCHMARK (TOP-{TOP_K}) ===")
    print(df.to_string(index=False))

    ax = df.set_index("mode").plot(kind="bar", figsize=(8, 4.5), ylim=(0, 1.05))
    plt.title(f"Comparaison RAG : BM25 vs Sémantique vs Hybride (Top-{TOP_K})")
    plt.ylabel("Score")
    plt.xticks(rotation=0)
    plt.tight_layout()
    plt.savefig(REPORT_DIR / "plot_rag_benchmark.png", dpi=150)
    plt.close()

    # E2E RAG + NLI sample verification
    sample = generate_explanation({
        "prediction": "PNEUMONIA",
        "confidence": 0.9123,
        "heatmap_region": "bas droite",
        "noise_level": "gaussian_sigma_0.15",
    })
    verif = verify_explanation({
        "explanation": sample["explanation"],
        "references": sample["references"],
        "prediction": "PNEUMONIA",
        "confidence": 0.9123,
    })
    print("\n=== E2E RAG + NLI VERIFICATION CHECK ===")
    print(f"Mode        : {sample['mode']}")
    print(f"Citations   : {sample['citations']}")
    print(f"Status NLI  : {verif['verification_status']} (faithfulness={verif['faithfulness_score']})")


if __name__ == "__main__":
    main()
