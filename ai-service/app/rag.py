
import os
from functools import lru_cache
from pathlib import Path
from typing import Dict, List

import chromadb
from sentence_transformers import SentenceTransformer


# ==========================================
# CONFIGURATION
# ==========================================

CHROMA_DB_DIR = Path(
    os.getenv(
        "CHROMA_DB_DIR",
        "/srv/rag/vectorstore/chroma_db"
    )
)

COLLECTION_NAME = "medvision_scientific_corpus"

MODEL_NAME = (
    "sentence-transformers/"
    "paraphrase-multilingual-MiniLM-L12-v2"
)


# ==========================================
# CHARGEMENT DES RESSOURCES
# ==========================================

@lru_cache(maxsize=1)
def load_embedding_model():
    print("Chargement du modèle d'embeddings...")

    model = SentenceTransformer(
        MODEL_NAME,
        device="cpu"
    )

    print("Modèle d'embeddings chargé.")

    return model


@lru_cache(maxsize=1)
def get_collection():
    if not CHROMA_DB_DIR.exists():
        raise FileNotFoundError(
            f"Base ChromaDB introuvable : {CHROMA_DB_DIR}"
        )

    client = chromadb.PersistentClient(
        path=str(CHROMA_DB_DIR)
    )

    collection = client.get_collection(
        name=COLLECTION_NAME
    )

    if collection.count() == 0:
        raise ValueError("La collection ChromaDB est vide.")

    print(
        f"ChromaDB connectée : {collection.count()} vecteurs."
    )

    return collection


# ==========================================
# RECHERCHE SÉMANTIQUE
# ==========================================

def search(
    query: str,
    top_k: int = 5,
    mode: str = "semantic"
) -> List[Dict]:

    if not query or not query.strip():
        raise ValueError("La question ne peut pas être vide.")

    if top_k < 1:
        raise ValueError("top_k doit être supérieur ou égal à 1.")

    if mode not in ("semantic", "hybrid"):
        raise ValueError(f"Mode RAG inconnu : {mode}")

    model = load_embedding_model()
    collection = get_collection()

    total_vectors = collection.count()
    number_results = min(top_k, total_vectors)

    query_embedding = model.encode(
        query,
        normalize_embeddings=True
    )

    results = collection.query(
        query_embeddings=[query_embedding.tolist()],
        n_results=number_results,
        include=[
            "documents",
            "metadatas",
            "distances"
        ]
    )

    retrieved_documents = []

    for index, chunk_id in enumerate(results["ids"][0]):

        document = results["documents"][0][index]
        metadata = results["metadatas"][0][index]
        distance = results["distances"][0][index]

        retrieved_documents.append({
            "id": chunk_id,

            # Informations documentaires
            "title": metadata.get("title", ""),
            "source": metadata.get("source") or metadata.get("filename", ""),
            "document_id": metadata.get("document_id", ""),
            "category": metadata.get("category", ""),

            # Informations bibliographiques
            "authors": metadata.get("authors", ""),
            "year": metadata.get("year"),
            "doi": metadata.get("doi", ""),
            "url": metadata.get("url", ""),

            # Localisation du passage
            "page_number": metadata.get("page_number"),
            "chunk_index": metadata.get("chunk_index"),

            # Contenu scientifique
            "text": document,

            # Informations de recherche
            "rank": index + 1,
            "score": round(1.0 - float(distance), 6),
            "distance": round(float(distance), 6)
        })

    return retrieved_documents


# ==========================================
# COMPATIBILITÉ AVEC RAG_PIPELINE
# ==========================================

def get_retriever():
    return get_collection()


def hybrid_search(
    query: str,
    top_k: int = 5,
    mode: str = "semantic"
) -> List[Dict]:

    return search(
        query=query,
        top_k=top_k,
        mode=mode
    )
