"""Hybrid medical RAG retrieval engine (BM25 + dense/TF-IDF semantics + RRF)."""

import json
import math
import os
import re
import unicodedata
from collections import Counter
from pathlib import Path
from typing import Dict, List, Optional

import numpy as np

DEFAULT_CORPUS_PATH = Path(__file__).resolve().parent / "corpus.json"
USE_SENTENCE_TRANSFORMER = os.getenv("RAG_USE_ST", "false").lower() == "true"
EMBEDDING_MODEL_NAME = os.getenv("RAG_EMBEDDING_MODEL", "all-MiniLM-L6-v2")

_FRENCH_EN_STOPWORDS = {
    "a", "au", "aux", "avec", "ce", "ces", "dans", "de", "des", "du", "elle", "en", "et",
    "est", "il", "ils", "je", "la", "le", "les", "leur", "leurs", "mais", "me", "ne", "nos",
    "notre", "nous", "on", "ou", "par", "pas", "pour", "qu", "que", "qui", "sa", "se", "ses",
    "son", "sur", "ta", "te", "tes", "toi", "ton", "tu", "un", "une", "vos", "votre", "vous",
    "the", "and", "for", "with", "that", "this", "from", "are", "was", "were", "into",
}


def tokenize(text: str) -> List[str]:
    """Normalize accents/case and split text into informative alphanumeric tokens."""
    normalized = unicodedata.normalize("NFKD", text.lower())
    ascii_text = "".join(ch for ch in normalized if not unicodedata.combining(ch))
    raw_tokens = re.findall(r"[a-z0-9]{2,}", ascii_text)
    return [tok for tok in raw_tokens if tok not in _FRENCH_EN_STOPWORDS]


class HybridMedicalRetriever:
    """In-memory hybrid retriever combining Okapi BM25, vector cosine similarity, and RRF."""

    def __init__(self, corpus_path: Optional[Path] = None):
        path = Path(corpus_path) if corpus_path is not None else DEFAULT_CORPUS_PATH
        with open(path, "r", encoding="utf-8") as handle:
            self.documents: List[Dict] = json.load(handle)

        self.doc_texts = [f"{d['title']}. {d['text']}" for d in self.documents]
        self.tokenized_docs = [tokenize(t) for t in self.doc_texts]
        self.doc_freqs: Counter = Counter()
        for tokens in self.tokenized_docs:
            for term in set(tokens):
                self.doc_freqs[term] += 1

        self.num_docs = len(self.documents)
        self.avg_dl = sum(len(t) for t in self.tokenized_docs) / max(self.num_docs, 1)
        self.vocab = {term: idx for idx, term in enumerate(sorted(self.doc_freqs.keys()))}
        self.idf = {
            term: math.log(1.0 + (self.num_docs - df + 0.5) / (df + 0.5))
            for term, df in self.doc_freqs.items()
        }

        self._st_model = None
        self.doc_embeddings = self._build_dense_matrix()

    def _build_dense_matrix(self) -> np.ndarray:
        if USE_SENTENCE_TRANSFORMER:
            try:
                from sentence_transformers import SentenceTransformer

                self._st_model = SentenceTransformer(EMBEDDING_MODEL_NAME)
                emb = self._st_model.encode(self.doc_texts, normalize_embeddings=True)
                return np.asarray(emb, dtype=np.float32)
            except Exception:
                self._st_model = None

        return self._tfidf_matrix(self.tokenized_docs)

    def _tfidf_vector(self, tokens: List[str]) -> np.ndarray:
        vec = np.zeros(len(self.vocab), dtype=np.float32)
        counts = Counter(tokens)
        length = max(len(tokens), 1)
        for term, tf in counts.items():
            idx = self.vocab.get(term)
            if idx is not None:
                vec[idx] = (1.0 + math.log(tf)) * self.idf[term] / math.sqrt(length)
        norm = float(np.linalg.norm(vec))
        return vec / norm if norm > 1e-12 else vec

    def _tfidf_matrix(self, tokenized_list: List[List[str]]) -> np.ndarray:
        if not tokenized_list:
            return np.zeros((0, len(self.vocab)), dtype=np.float32)
        return np.vstack([self._tfidf_vector(toks) for toks in tokenized_list])

    def _encode_query(self, query: str) -> np.ndarray:
        if self._st_model is not None:
            emb = self._st_model.encode([query], normalize_embeddings=True)[0]
            return np.asarray(emb, dtype=np.float32)
        return self._tfidf_vector(tokenize(query))

    def bm25_scores(self, query: str, k1: float = 1.5, b: float = 0.75) -> np.ndarray:
        """Compute Okapi BM25 scores for all documents."""
        q_tokens = tokenize(query)
        scores = np.zeros(self.num_docs, dtype=np.float64)
        for idx, doc_tokens in enumerate(self.tokenized_docs):
            dl = len(doc_tokens)
            tf_map = Counter(doc_tokens)
            score = 0.0
            for term in q_tokens:
                if term not in tf_map:
                    continue
                tf = tf_map[term]
                idf = self.idf.get(term, 0.0)
                denom = tf + k1 * (1.0 - b + b * dl / max(self.avg_dl, 1e-9))
                score += idf * (tf * (k1 + 1.0)) / denom
            scores[idx] = score
        return scores

    def semantic_scores(self, query: str) -> np.ndarray:
        """Compute cosine similarity against dense (SentenceTransformer or TF-IDF) doc vectors."""
        q_vec = self._encode_query(query)
        return (self.doc_embeddings @ q_vec).astype(np.float64)

    def search(self, query: str, top_k: int = 4, mode: str = "hybrid", rrf_k: int = 60) -> List[Dict]:
        """Retrieve ranked passages using ``bm25``, ``semantic``, or ``hybrid`` (RRF)."""
        if self.num_docs == 0:
            return []

        bm25 = self.bm25_scores(query)
        sem = self.semantic_scores(query)

        if mode == "bm25":
            final = bm25
        elif mode == "semantic":
            final = sem
        elif mode == "hybrid":
            bm25_order = np.argsort(-bm25)
            sem_order = np.argsort(-sem)
            bm25_ranks = np.empty(self.num_docs, dtype=int)
            sem_ranks = np.empty(self.num_docs, dtype=int)
            bm25_ranks[bm25_order] = np.arange(1, self.num_docs + 1)
            sem_ranks[sem_order] = np.arange(1, self.num_docs + 1)
            final = (1.0 / (rrf_k + bm25_ranks)) + (1.0 / (rrf_k + sem_ranks))
        else:
            raise ValueError(f"Mode RAG inconnu : {mode}")

        order = np.argsort(-final)[:top_k]
        results = []
        for rank, idx in enumerate(order, start=1):
            doc = self.documents[int(idx)]
            results.append({
                "id": doc["id"],
                "title": doc["title"],
                "source": doc["source"],
                "category": doc["category"],
                "text": doc["text"],
                "rank": rank,
                "score": round(float(final[int(idx)]), 6),
                "bm25_score": round(float(bm25[int(idx)]), 4),
                "semantic_score": round(float(sem[int(idx)]), 4),
            })
        return results


_DEFAULT_RETRIEVER: Optional[HybridMedicalRetriever] = None


def get_retriever() -> HybridMedicalRetriever:
    """Return a lazily cached singleton retriever."""
    global _DEFAULT_RETRIEVER
    if _DEFAULT_RETRIEVER is None:
        _DEFAULT_RETRIEVER = HybridMedicalRetriever()
    return _DEFAULT_RETRIEVER


def hybrid_search(query: str, top_k: int = 4, mode: str = "hybrid") -> List[Dict]:
    """Convenience wrapper over the default retriever."""
    return get_retriever().search(query=query, top_k=top_k, mode=mode)
