"""Patient-level deduplicated train/val/test split script (Phase IA-2).

Intended for Kaggle or local Chest X-Ray datasets organized under
``ROOT/{train,val,test}/{NORMAL,PNEUMONIA}``.
"""

import hashlib
import os
import re
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.model_selection import StratifiedGroupKFold

ROOT = os.getenv("DATASET_ROOT", "/kaggle/input/chest-xray-pneumonia/chest_xray")
OUT_DIR = Path(os.getenv("SPLIT_OUT_DIR", "splits"))
SEED = 42


def md5_file(path: Path) -> str:
    """Compute MD5 digest of an image file to remove exact duplicates."""
    hasher = hashlib.md5()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(8192), b""):
            hasher.update(chunk)
    return hasher.hexdigest()


def extract_patient_id(filename: str) -> str:
    """Extract patient identifier from Kaggle Chest X-Ray filenames.

    Examples:
        person123_bacteria_456.jpeg -> person123
        IM-0123-0001.jpeg           -> IM-0123
        NORMAL2-IM-0456-0001.jpeg   -> IM-0456
    """
    person_match = re.match(r"^(person\d+)", filename, re.IGNORECASE)
    if person_match:
        return person_match.group(1).lower()
    im_match = re.search(r"(IM-\d+)", filename, re.IGNORECASE)
    if im_match:
        return im_match.group(1).upper()
    return f"unknown_{filename}"


def collect_images(root: str) -> pd.DataFrame:
    """Scan all source splits, compute MD5 and patient ID, and deduplicate."""
    rows = []
    seen_hashes = set()
    root_path = Path(root)

    for orig_split in ("train", "val", "test"):
        for label, cls_name in enumerate(("NORMAL", "PNEUMONIA")):
            folder = root_path / orig_split / cls_name
            if not folder.exists():
                continue
            for img_path in sorted(folder.iterdir()):
                if img_path.name.startswith("._") or img_path.suffix.lower() not in (".jpg", ".jpeg", ".png"):
                    continue
                digest = md5_file(img_path)
                if digest in seen_hashes:
                    continue
                seen_hashes.add(digest)
                rows.append({
                    "path": str(img_path),
                    "label": label,
                    "class_name": cls_name,
                    "patient_id": extract_patient_id(img_path.name),
                    "md5": digest,
                })

    return pd.DataFrame(rows)


def split_by_patient(df: pd.DataFrame, seed: int = SEED):
    """Split dataframe into ~70% train / 15% val / 15% test with zero patient overlap."""
    sgkf_outer = StratifiedGroupKFold(n_splits=10, shuffle=True, random_state=seed)
    folds = list(sgkf_outer.split(df, df["label"], df["patient_id"]))

    # Use 7 folds for train (~70%), 1.5 -> 2 folds test (~20%) or split remaining 3 folds 50/50
    holdout_idx = np.concatenate([folds[0][1], folds[1][1], folds[2][1]])
    train_mask = np.ones(len(df), dtype=bool)
    train_mask[holdout_idx] = False

    train_df = df[train_mask].reset_index(drop=True)
    holdout_df = df[~train_mask].reset_index(drop=True)

    sgkf_inner = StratifiedGroupKFold(n_splits=2, shuffle=True, random_state=seed)
    val_rel_idx, test_rel_idx = next(
        sgkf_inner.split(holdout_df, holdout_df["label"], holdout_df["patient_id"])
    )
    val_df = holdout_df.iloc[val_rel_idx].reset_index(drop=True)
    test_df = holdout_df.iloc[test_rel_idx].reset_index(drop=True)

    # Hard leak assertions
    train_patients = set(train_df["patient_id"])
    val_patients = set(val_df["patient_id"])
    test_patients = set(test_df["patient_id"])
    assert train_patients.isdisjoint(val_patients), "Patient leak between train and val!"
    assert train_patients.isdisjoint(test_patients), "Patient leak between train and test!"
    assert val_patients.isdisjoint(test_patients), "Patient leak between val and test!"

    return train_df, val_df, test_df


def main():
    df = collect_images(ROOT)
    if df.empty:
        raise RuntimeError(f"No images found under {ROOT}")

    train_df, val_df, test_df = split_by_patient(df)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    train_df.to_csv(OUT_DIR / "train.csv", index=False)
    val_df.to_csv(OUT_DIR / "val.csv", index=False)
    test_df.to_csv(OUT_DIR / "test.csv", index=False)

    for name, part in (("train", train_df), ("val", val_df), ("test", test_df)):
        pct = 100.0 * (part["label"] == 1).mean()
        print(f"{name:5s}: {len(part):5d} images | {part['patient_id'].nunique():4d} patients | {pct:.1f}% PNEUMONIA")

    counts = train_df["label"].value_counts().sort_index()
    total = len(train_df)
    weights = [round(total / (2.0 * counts[c]), 4) for c in (0, 1)]
    print(f"Suggested class weights [NORMAL, PNEUMONIA]: {weights}")


if __name__ == "__main__":
    main()
