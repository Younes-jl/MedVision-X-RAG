
import json
from pathlib import Path

import chromadb
from sentence_transformers import SentenceTransformer

# Chemins du projet
AI_DIR = Path(__file__).resolve().parents[3]

INPUT_FILE = (
    AI_DIR / "src/rag/corpus/processed/chunks.jsonl"
)

DB_DIR = (
    AI_DIR / "src/rag/vectorstore/chroma_db"
)

COLLECTION_NAME = "medvision_scientific_corpus"

MODEL_NAME = (
    "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
)

BATCH_SIZE = 32


def load_chunks():
    chunks = []

    with open(INPUT_FILE, "r", encoding="utf-8") as file:
        for line in file:
            if line.strip():
                chunks.append(json.loads(line))

    return chunks


def create_metadata(chunk):
    """Créer des métadonnées compatibles avec ChromaDB."""

    metadata = {
        "document_id": str(chunk["document_id"]),
        "filename": str(chunk["filename"]),
        "page_number": int(chunk["page_number"]),
        "chunk_index": int(chunk["chunk_index"])
    }

    document_metadata = chunk.get("metadata", {})

    for field in [
        "title",
        "authors",
        "year",
        "source",
        "doi",
        "pmid",
        "pmcid",
        "category",
        "license",
        "url"
    ]:
        value = document_metadata.get(field)

        if value is not None and str(value).strip():
            metadata[field] = str(value).strip()

    return metadata


def build_vector_store():

    if not INPUT_FILE.exists():
        raise FileNotFoundError(
            f"Fichier introuvable : {INPUT_FILE}"
        )

    # 1. Charger les chunks
    chunks = load_chunks()

    if not chunks:
        print("Aucun chunk trouvé.")
        return

    print("Nombre de chunks :", len(chunks))

    # 2. Vérifier les identifiants
    ids = [chunk["chunk_id"] for chunk in chunks]

    if len(ids) != len(set(ids)):
        raise ValueError(
            "Des chunk_id sont dupliqués dans chunks.jsonl."
        )

    # 3. Charger le modèle
    print("\nChargement du modèle d'embeddings...")

    model = SentenceTransformer(
        MODEL_NAME,
        device="cpu"
    )

    print("Modèle chargé :", MODEL_NAME)

    # 4. Initialiser ChromaDB
    DB_DIR.mkdir(parents=True, exist_ok=True)

    client = chromadb.PersistentClient(
        path=str(DB_DIR)
    )

    # 5. Supprimer l'ancienne collection
    existing_collections = [
        collection.name
        for collection in client.list_collections()
    ]

    if COLLECTION_NAME in existing_collections:
        print("\nSuppression de l'ancienne collection...")

        client.delete_collection(
            name=COLLECTION_NAME
        )

        print("Ancienne collection supprimée.")

    # 6. Créer une collection vide
    collection = client.create_collection(
        name=COLLECTION_NAME,
        metadata={"hnsw:space": "cosine"}
    )

    print("Nouvelle collection créée.")

    # 7. Générer et enregistrer les embeddings
    print("\nGénération des embeddings...")

    for start in range(0, len(chunks), BATCH_SIZE):

        batch = chunks[start:start + BATCH_SIZE]

        texts = [
            chunk["text"]
            for chunk in batch
        ]

        embeddings = model.encode(
            texts,
            normalize_embeddings=True,
            show_progress_bar=False
        )

        batch_ids = [
            chunk["chunk_id"]
            for chunk in batch
        ]

        metadatas = [
            create_metadata(chunk)
            for chunk in batch
        ]

        collection.add(
            ids=batch_ids,
            documents=texts,
            embeddings=embeddings.tolist(),
            metadatas=metadatas
        )

        print(
            f"Chunks traités : "
            f"{min(start + BATCH_SIZE, len(chunks))}/{len(chunks)}"
        )

    # 8. Vérification finale
    print("\n========== VECTOR STORE ==========")
    print("Chunks sources :", len(chunks))
    print("Nombre de vecteurs :", collection.count())
    print("Base vectorielle :", DB_DIR)
    print("Collection :", COLLECTION_NAME)

    if collection.count() != len(chunks):
        raise RuntimeError(
            "Le nombre de vecteurs ne correspond pas au nombre de chunks."
        )

    print("\nReconstruction terminée avec succès !")


if __name__ == "__main__":
    build_vector_store()
