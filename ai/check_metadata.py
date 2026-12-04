import json

path = "src/rag/corpus/processed/pages.jsonl"

with open(path, encoding="utf-8") as f:
    rows = [json.loads(line) for line in f]

ids = ["a1", "a2", "a3", "a4", "a5", "a6"]

for doc_id in ids:
    pages = [r for r in rows if r.get("document_id") == doc_id]

    title = (
        pages[0].get("metadata", {}).get("title", "NON TROUVE")
        if pages else "DOCUMENT INTROUVABLE"
    )

    print(f"{doc_id} : {len(pages)} pages | Titre : {title}")