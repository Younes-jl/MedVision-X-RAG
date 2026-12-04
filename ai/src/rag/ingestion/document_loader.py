
import json
import hashlib
from pathlib import Path

import fitz
import pandas as pd


# ==========================================
# 1. CONFIGURATION
# ==========================================

# Racine du dossier ai/
AI_DIR = Path(__file__).resolve().parents[3]

DOCUMENTS_DIR = AI_DIR / "src/rag/corpus/documents"
METADATA_FILE = AI_DIR / "src/rag/corpus/metadata/documents.csv"
OUTPUT_DIR = AI_DIR / "src/rag/corpus/processed"

OUTPUT_FILE = OUTPUT_DIR / "pages.jsonl"


# ==========================================
# 2. CHARGEMENT DES METADONNEES
# ==========================================

def load_metadata():

    if not METADATA_FILE.exists():
        print("Fichier metadata introuvable.")
        return {}

    dataframe = pd.read_csv(
        METADATA_FILE,
        dtype=str
    ).fillna("")

    metadata = {}

    for _, row in dataframe.iterrows():

        metadata[row["document_id"]] = row.to_dict()

    return metadata


# ==========================================
# 3. EXTRACTION DU TEXTE PDF
# ==========================================

def extract_pdf(pdf_path, metadata):

    pages = []

    document_id = pdf_path.stem

    try:

        with fitz.open(pdf_path) as pdf:

            print(f"Lecture : {pdf_path.name}")

            for page_number, page in enumerate(pdf, start=1):

                text = page.get_text("text")

                text = text.strip()

                if not text:
                    continue

                page_data = {

                    "page_id": f"{document_id}_page_{page_number}",

                    "document_id": document_id,

                    "filename": pdf_path.name,

                    "source_path": str(
                        pdf_path.relative_to(AI_DIR)
                    ),

                    "page_number": page_number,

                    "text": text,

                    "char_count": len(text),

                    "content_hash": hashlib.sha256(
                        text.encode("utf-8")
                    ).hexdigest(),

                    "metadata": metadata.get(
                        document_id, {}
                    )
                }

                pages.append(page_data)

    except Exception as error:

        print(f"Erreur PDF {pdf_path.name}: {error}")

    return pages


# ==========================================
# 4. TRAITEMENT DU CORPUS
# ==========================================

def load_corpus():

    OUTPUT_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    if not DOCUMENTS_DIR.exists():
        raise FileNotFoundError(
            f"Dossier introuvable : {DOCUMENTS_DIR}"
        )

    metadata = load_metadata()

    pdf_files = sorted(
        DOCUMENTS_DIR.rglob("*.pdf")
    )

    print("\n========== CORPUS SCIENTIFIQUE ==========")
    print("PDF trouvés :", len(pdf_files))

    if not pdf_files:
        print("Aucun PDF à traiter.")
        return

    total_pages = 0
    empty_pdfs = []
    failed_pdfs = []

    with open(
        OUTPUT_FILE,
        "w",
        encoding="utf-8"
    ) as output:

        for pdf_path in pdf_files:

            pages = extract_pdf(
                pdf_path,
                metadata
            )

            if not pages:

                empty_pdfs.append(pdf_path.name)

                continue

            for page_data in pages:

                output.write(
                    json.dumps(
                        page_data,
                        ensure_ascii=False
                    ) + "\n"
                )

            total_pages += len(pages)

            print(
                f"  {len(pages)} pages extraites"
            )

    print("\n========== RÉSULTATS ==========")
    print("PDF trouvés :", len(pdf_files))
    print("Pages extraites :", total_pages)
    print("PDF sans texte :", len(empty_pdfs))
    print("Fichier généré :", OUTPUT_FILE)

    if empty_pdfs:

        print("\nPDF nécessitant une vérification OCR :")

        for filename in empty_pdfs:
            print("-", filename)


# ==========================================
# 5. EXECUTION
# ==========================================

if __name__ == "__main__":
    load_corpus()
