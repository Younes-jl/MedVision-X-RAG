
from pathlib import Path
from functools import lru_cache

import chromadb
from sentence_transformers import SentenceTransformer


# ==========================================
# CONFIGURATION
# ==========================================

AI_DIR = Path(__file__).resolve().parents[3]

DB_DIR = AI_DIR / "src/rag/vectorstore/chroma_db"

MODEL_NAME = (
    "sentence-transformers/"
    "paraphrase-multilingual-MiniLM-L12-v2"
)

COLLECTION_NAME = "medvision_scientific_corpus"


# ==========================================
# CHARGEMENT DES RESSOURCES
# ==========================================

@lru_cache(maxsize=1)
def load_embedding_model():
    """Charger le modèle une seule fois."""

    print("Chargement du modèle d'embeddings...")

    model = SentenceTransformer(
        MODEL_NAME,
        device="cpu"
    )

    print("Modèle chargé avec succès.")

    return model


def load_collection():
    """Connexion à la collection ChromaDB."""

    if not DB_DIR.exists():
        raise FileNotFoundError(
            f"Base vectorielle introuvable : {DB_DIR}"
        )

    client = chromadb.PersistentClient(
        path=str(DB_DIR)
    )

    collection = client.get_collection(
        name=COLLECTION_NAME
    )

    if collection.count() == 0:
        raise ValueError("La collection est vide.")

    return collection


# ==========================================
# RECHERCHE SÉMANTIQUE
# ==========================================

def search_documents(question, top_k=5):

    if not question or not question.strip():
        raise ValueError("La question ne peut pas être vide.")

    if top_k < 1:
        raise ValueError("top_k doit être supérieur ou égal à 1.")

    # 1. Charger le modèle
    model = load_embedding_model()

    # 2. Charger la collection
    collection = load_collection()

    total_vectors = collection.count()
    number_results = min(top_k, total_vectors)

    # 3. Transformer la question en embedding
    question_embedding = model.encode(
        question,
        normalize_embeddings=True
    )

    # 4. Recherche dans ChromaDB
    results = collection.query(
        query_embeddings=[
            question_embedding.tolist()
        ],
        n_results=number_results,
        include=[
            "documents",
            "metadatas",
            "distances"
        ]
    )

    # 5. Affichage
    print("\n========== RECHERCHE RAG ==========")
    print("Question :", question)
    print("Vecteurs disponibles :", total_vectors)
    print("Résultats récupérés :", len(results["ids"][0]))

    for index, chunk_id in enumerate(results["ids"][0]):

        document = results["documents"][0][index]
        metadata = results["metadatas"][0][index]
        distance = results["distances"][0][index]

        print(f"\n========== CHUNK {index + 1} ==========")

        print("Chunk ID :", chunk_id)
        print("Document ID :", metadata.get("document_id"))
        print("Fichier :", metadata.get("filename"))
        print("Titre :", metadata.get("title", "Non renseigné"))
        print("Catégorie :", metadata.get("category", "Non renseignée"))
        print("Page :", metadata.get("page_number"))
        print("Distance cosinus :", round(distance, 4))

        print("\nContenu :")
        print(document[:1000])

    return results


# ==========================================
# TESTS
# ==========================================

if __name__ == "__main__":

    questions = [
        (
            "Quels sont les signes radiologiques visibles sur une "
            "radiographie thoracique chez un patient atteint de pneumonie ?"
        ),
        "What are the radiological findings associated "
        "with pneumonia on chest X-rays?",

        "How do Vision Transformers improve chest X-ray "
        "classification?",

        "What are the main causes of hallucinations "
        "in medical large language models?",

        "How does retrieval augmented generation "
        "improve the reliability of LLMs in healthcare?"
    ]

    for question in questions:
        search_documents(question, top_k=5)
