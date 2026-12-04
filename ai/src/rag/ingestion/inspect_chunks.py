
import json
from collections import defaultdict
from pathlib import Path

AI_DIR = Path(__file__).resolve().parents[3]

CHUNKS_FILE = (
    AI_DIR / "src/rag/corpus/processed/chunks.jsonl"
)

chunks_by_document = defaultdict(list)

with open(CHUNKS_FILE, "r", encoding="utf-8") as file:
    for line in file:
        if line.strip():
            chunk = json.loads(line)
            chunks_by_document[chunk["document_id"]].append(chunk)

print("\n========== RÉPARTITION DES CHUNKS ==========")

for document_id, chunks in sorted(chunks_by_document.items()):

    sizes = [chunk["char_count"] for chunk in chunks]

    print(f"\nDocument : {document_id}")
    print("Nombre de chunks :", len(chunks))
    print("Taille minimale :", min(sizes))
    print("Taille maximale :", max(sizes))
    print("Taille moyenne :", round(sum(sizes) / len(sizes)))

    print("\nDernier chunk :")
    print(chunks[-1]["text"][-350:])

print("\n========== BILAN ==========")
print("Documents présents :", len(chunks_by_document))
print("Total chunks :", sum(len(c) for c in chunks_by_document.values()))
