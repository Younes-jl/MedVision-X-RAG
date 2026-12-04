
import json
import re
from pathlib import Path

AI_DIR = Path(__file__).resolve().parents[3]

INPUT_FILE = (
    AI_DIR / "src/rag/corpus/processed/pages.jsonl"
)

OUTPUT_FILE = (
    AI_DIR / "src/rag/corpus/processed/chunks.jsonl"
)

CHUNK_SIZE = 2500
CHUNK_OVERLAP = 350


# ==========================================
# 1. NETTOYAGE DU TEXTE
# ==========================================

def clean_text(text):
    """Nettoyer le texte tout en conservant les paragraphes."""

    # Corriger certains ligatures PDF
    text = text.replace("\ufb01", "fi")
    text = text.replace("\ufb02", "fl")
    text = text.replace("\ufb00", "ff")

    # Réunir les mots coupés entre deux lignes
    text = re.sub(
        r"(?<=\w)-\s*\n\s*(?=\w)",
        "",
        text
    )

    # Normaliser les retours à la ligne
    text = text.replace("\r\n", "\n")
    text = text.replace("\r", "\n")

    # Supprimer les numéros de page isolés
    text = re.sub(
        r"(?m)^\s*(?:Page\s+)?\d+\s*$",
        "",
        text,
        flags=re.IGNORECASE
    )

    # Nettoyer les espaces sans supprimer les paragraphes
    lines = []

    for line in text.split("\n"):
        line = re.sub(r"[ \t]+", " ", line)
        line = line.strip()

        if line:
            lines.append(line)

    # Reconstituer les paragraphes
    text = "\n".join(lines)

    return text.strip()


# ==========================================
# 2. DÉTECTION DES RÉFÉRENCES
# ==========================================

REFERENCE_PATTERN = re.compile(
    r"^\s*(?:"
    r"references|"
    r"bibliography|"
    r"literature\s+cited|"
    r"works\s+cited|"
    r"reference\s+list"
    r")\s*[:.]?\s*$",
    re.IGNORECASE
)


def remove_references_section(text):
    """
    Supprimer le contenu à partir d'un titre de bibliographie.
    Le titre doit être isolé sur une ligne.
    """

    lines = text.split("\n")

    for index, line in enumerate(lines):

        if REFERENCE_PATTERN.match(line):
            return "\n".join(lines[:index]).strip(), True

    return text.strip(), False


# ==========================================
# 3. DÉCOUPAGE EN UNITÉS
# ==========================================

def split_long_paragraph(paragraph):
    """Découper un long paragraphe en phrases."""

    sentences = re.split(
        r"(?<=[.!?])\s+(?=[A-Z0-9])",
        paragraph
    )

    units = []
    current = ""

    for sentence in sentences:

        sentence = sentence.strip()

        if not sentence:
            continue

        if len(sentence) > CHUNK_SIZE:

            if current:
                units.append(current)
                current = ""

            # Découpage de secours pour les phrases trop longues
            while len(sentence) > CHUNK_SIZE:

                cut = sentence.rfind(
                    " ",
                    0,
                    CHUNK_SIZE
                )

                if cut <= 0:
                    cut = CHUNK_SIZE

                units.append(sentence[:cut].strip())
                sentence = sentence[cut:].strip()

            if sentence:
                current = sentence

        elif not current:
            current = sentence

        elif len(current) + len(sentence) + 1 <= CHUNK_SIZE:
            current += " " + sentence

        else:
            units.append(current)
            current = sentence

    if current:
        units.append(current)

    return units


def split_into_units(text):
    """Conserver les paragraphes et les phrases."""

    paragraphs = re.split(r"\n\s*\n", text)

    units = []

    for paragraph in paragraphs:

        paragraph = paragraph.strip()

        if not paragraph:
            continue

        if len(paragraph) <= CHUNK_SIZE:
            units.append(paragraph)

        else:
            units.extend(
                split_long_paragraph(paragraph)
            )

    return units


# ==========================================
# 4. CRÉATION DES CHUNKS AVEC OVERLAP
# ==========================================

def split_into_chunks(text):

    units = split_into_units(text)

    chunks = []
    current = []

    current_length = 0

    for unit in units:

        additional_length = len(unit) + (
            1 if current else 0
        )

        if (
            current
            and current_length + additional_length > CHUNK_SIZE
        ):

            chunks.append("\n\n".join(current))

            # Garder une partie du contexte précédent
            overlap_units = []
            overlap_length = 0

            for previous_unit in reversed(current):

                if overlap_length + len(previous_unit) > CHUNK_OVERLAP:
                    break

                overlap_units.insert(0, previous_unit)
                overlap_length += len(previous_unit)

            current = overlap_units
            current_length = len(
                "\n\n".join(current)
            )

        current.append(unit)

        current_length = len(
            "\n\n".join(current)
        )

    if current:
        chunks.append("\n\n".join(current))

    return chunks


# ==========================================
# 5. TRAITEMENT DU CORPUS
# ==========================================

def create_chunks():

    if not INPUT_FILE.exists():
        raise FileNotFoundError(
            f"Fichier introuvable : {INPUT_FILE}"
        )

    OUTPUT_FILE.parent.mkdir(
        parents=True,
        exist_ok=True
    )

    total_pages = 0
    total_chunks = 0
    skipped_reference_pages = 0

    # Suivre les documents dont la bibliographie a commencé
    documents_in_references = set()

    with open(INPUT_FILE, "r", encoding="utf-8") as source, \
         open(OUTPUT_FILE, "w", encoding="utf-8") as output:

        for line in source:

            page = json.loads(line)

            document_id = page["document_id"]

            total_pages += 1

            # Ne plus indexer les pages après le début
            # de la bibliographie du document
            if document_id in documents_in_references:
                skipped_reference_pages += 1
                continue

            text = clean_text(page["text"])

            # Détecter et retirer la bibliographie
            text, references_found = remove_references_section(
                text
            )

            if references_found:
                documents_in_references.add(document_id)

            if not text.strip():
                continue

            page_chunks = split_into_chunks(text)

            for index, chunk_text in enumerate(
                page_chunks,
                start=1
            ):

                chunk_data = {
                    "chunk_id": (
                        f"{page['page_id']}_chunk_{index}"
                    ),
                    "document_id": document_id,
                    "filename": page["filename"],
                    "page_number": page["page_number"],
                    "chunk_index": index,
                    "text": chunk_text,
                    "char_count": len(chunk_text),
                    "metadata": page.get("metadata", {})
                }

                output.write(
                    json.dumps(
                        chunk_data,
                        ensure_ascii=False
                    ) + "\n"
                )

                total_chunks += 1

    print("\n========== CHUNKING ==========")
    print("Pages examinées :", total_pages)
    print("Pages ignorées après bibliographie :", skipped_reference_pages)
    print("Chunks générés :", total_chunks)
    print("Taille cible :", CHUNK_SIZE)
    print("Overlap :", CHUNK_OVERLAP)
    print("Fichier généré :", OUTPUT_FILE)


if __name__ == "__main__":
    create_chunks()
