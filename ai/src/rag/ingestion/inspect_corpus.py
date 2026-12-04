
import hashlib
from pathlib import Path

AI_DIR = Path(__file__).resolve().parents[3]

DOCUMENTS_DIR = AI_DIR / "src/rag/corpus/documents"


def get_file_hash(file_path):
    sha256 = hashlib.sha256()

    with open(file_path, "rb") as file:
        for block in iter(lambda: file.read(8192), b""):
            sha256.update(block)

    return sha256.hexdigest()


def inspect_documents():

    pdf_files = sorted(DOCUMENTS_DIR.rglob("*.pdf"))

    hashes = {}

    print("\n========== CORPUS DOCUMENTS ==========")

    for pdf in pdf_files:

        file_hash = get_file_hash(pdf)
        document_id = pdf.stem

        print("\nNom :", pdf.name)
        print("Document ID :", document_id)
        print("Taille :", round(pdf.stat().st_size / 1024, 2), "KB")
        print("SHA256 :", file_hash)

        if file_hash in hashes:
            print("DOUBLON EXACT DE :", hashes[file_hash])
        else:
            hashes[file_hash] = pdf.name


if __name__ == "__main__":
    inspect_documents()
