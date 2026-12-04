import pymupdf
from pathlib import Path

PDF_DIR = (
    Path(__file__).resolve().parents[1]
    / "corpus"
    / "documents"
    / "radiology"
)

for pdf_path in sorted(PDF_DIR.glob("*.pdf")):
    print("\n" + "=" * 65)
    print(f"DOCUMENT : {pdf_path.name}")

    with pymupdf.open(pdf_path) as doc:
        text = "\n".join(
            page.get_text()
            for page in doc[:2]
        )

        print(text[:1800])