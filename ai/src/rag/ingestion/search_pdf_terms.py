
import json
import re
from pathlib import Path

AI_DIR = Path(__file__).resolve().parents[3]

PAGES_FILE = (
    AI_DIR / "src/rag/corpus/processed/pages.jsonl"
)

TERMS = [
    "consolidation",
    "ground-glass",
    "ground glass",
    "air bronchogram",
    "infiltration",
    "opacity",
    "opacities",
    "pleural effusion",
    "radiological findings",
    "radiographic findings",
]

TARGET_DOCUMENT = "article1"

def search_terms():
    matches = {term: [] for term in TERMS}

    with open(PAGES_FILE, "r", encoding="utf-8") as file:
        for line in file:
            page = json.loads(line)

            if page["document_id"] != TARGET_DOCUMENT:
                continue

            text = page["text"]

            for term in TERMS:
                if re.search(re.escape(term), text, re.IGNORECASE):
                    matches[term].append({
                        "page": page["page_number"],
                        "context": text[:]
                    })

    print("\n========== RECHERCHE DANS ARTICLE1 ==========")

    for term, results in matches.items():
        print(f"\nTerme : {term}")
        print("Pages trouvées :", [r["page"] for r in results])

        for result in results[:2]:
            text = result["context"]
            match = re.search(
                re.escape(term), text, re.IGNORECASE
            )

            if match:
                start = max(0, match.start() - 250)
                end = min(len(text), match.end() + 400)

                print(f"\nPage {result['page']} :")
                print(text[start:end].replace("\n", " "))

if __name__ == "__main__":
    search_terms()
