"""Unified training & evaluation script across models and seeds (Phases IA-3, IA-4, IA-6, IA-7).

Run from ``ai/`` (or Kaggle working directory containing ``splits/{train,val,test}.csv``).
"""

import os
import random
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from PIL import Image
from sklearn.metrics import (
    ConfusionMatrixDisplay,
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from torch.utils.data import DataLoader, Dataset
from torchvision import transforms

# Allow running both from ai/ and Kaggle standalone
try:
    from src.models.architectures import build_model
except ImportError:  # pragma: no cover
    import sys
    sys.path.append(str(Path(__file__).resolve().parents[1]))
    from src.models.architectures import build_model

# --- CONFIG ---
MODELS = [m.strip() for m in os.getenv("MODELS", "cnn,resnet18,vit_tiny").split(",") if m.strip()]
SEEDS = [int(s.strip()) for s in os.getenv("SEEDS", "42,43,44").split(",") if s.strip()]
EPOCHS = int(os.getenv("EPOCHS", "10"))
PATIENCE = int(os.getenv("PATIENCE", "3"))
BATCH_SIZE = int(os.getenv("BATCH_SIZE", "32"))
SPLIT_DIR = Path(os.getenv("SPLIT_DIR", "splits"))
OUT_DIR = Path(os.getenv("OUT_DIR", "."))

IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD = [0.229, 0.224, 0.225]

train_tf = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.RandomHorizontalFlip(p=0.5),
    transforms.RandomRotation(5),
    transforms.ToTensor(),
    transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD),
])

eval_tf = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD),
])


class CsvXrayDataset(Dataset):
    """Dataset reading image paths and binary labels from a split CSV."""

    def __init__(self, csv_path: Path, transform):
        self.df = pd.read_csv(csv_path)
        self.transform = transform

    def __len__(self):
        return len(self.df)

    def __getitem__(self, idx):
        row = self.df.iloc[idx]
        img = Image.open(row["path"]).convert("RGB")
        return self.transform(img), int(row["label"])


def set_seed(seed: int):
    """Set deterministic random seeds across Python, NumPy, and PyTorch."""
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    torch.cuda.manual_seed_all(seed)


@torch.no_grad()
def predict_probs(model, loader, device):
    """Collect ground-truth labels and positive-class probabilities."""
    model.eval()
    ys, probs = [], []
    for x, y in loader:
        logits = model(x.to(device))
        p = torch.softmax(logits, dim=1)[:, 1]
        ys.extend(y.numpy().tolist())
        probs.extend(p.cpu().numpy().tolist())
    return np.array(ys), np.array(probs)


def run_single(model_name: str, seed: int, device: torch.device):
    """Train one model with one seed, select best by val AUC, and evaluate on test."""
    set_seed(seed)
    train_ds = CsvXrayDataset(SPLIT_DIR / "train.csv", train_tf)
    val_ds = CsvXrayDataset(SPLIT_DIR / "val.csv", eval_tf)
    test_ds = CsvXrayDataset(SPLIT_DIR / "test.csv", eval_tf)

    train_loader = DataLoader(train_ds, batch_size=BATCH_SIZE, shuffle=True, num_workers=2)
    val_loader = DataLoader(val_ds, batch_size=BATCH_SIZE, shuffle=False, num_workers=2)
    test_loader = DataLoader(test_ds, batch_size=BATCH_SIZE, shuffle=False, num_workers=2)

    counts = train_ds.df["label"].value_counts().sort_index()
    weights = torch.tensor(
        [len(train_ds) / (2.0 * counts[0]), len(train_ds) / (2.0 * counts[1])],
        dtype=torch.float32,
        device=device,
    )
    criterion = nn.CrossEntropyLoss(weight=weights)

    model = build_model(model_name, num_classes=2, pretrained=True).to(device)
    lr = 5e-5 if model_name == "vit_tiny" else 1e-4
    optimizer = torch.optim.Adam(model.parameters(), lr=lr)

    best_val_auc = -1.0
    no_improve = 0
    ckpt_path = OUT_DIR / f"{model_name}_seed{seed}.pt"
    history = []

    for epoch in range(1, EPOCHS + 1):
        model.train()
        total_loss = 0.0
        for x, y in train_loader:
            x, y = x.to(device), y.to(device)
            optimizer.zero_grad()
            loss = criterion(model(x), y)
            loss.backward()
            optimizer.step()
            total_loss += loss.item()
        train_loss = total_loss / max(len(train_loader), 1)

        yv, pv = predict_probs(model, val_loader, device)
        val_auc = roc_auc_score(yv, pv)
        history.append({"epoch": epoch, "train_loss": train_loss, "val_auc": val_auc})
        print(f"[{model_name} | seed={seed}] Epoch {epoch:02d}/{EPOCHS} | train_loss={train_loss:.4f} | val_auc={val_auc:.4f}")

        if val_auc > best_val_auc:
            best_val_auc = val_auc
            no_improve = 0
            torch.save(model.state_dict(), ckpt_path)
        else:
            no_improve += 1
            if no_improve >= PATIENCE:
                print(f"Early stopping at epoch {epoch} (best val_auc={best_val_auc:.4f})")
                break

    pd.DataFrame(history).to_csv(OUT_DIR / f"history_{model_name}_seed{seed}.csv", index=False)

    model.load_state_dict(torch.load(ckpt_path, map_location=device))
    yt, pt = predict_probs(model, test_loader, device)
    pred = (pt > 0.5).astype(int)

    cm = confusion_matrix(yt, pred)
    ConfusionMatrixDisplay(cm, display_labels=["NORMAL", "PNEUMONIA"]).plot(cmap="Blues")
    plt.title(f"{model_name} seed {seed}")
    plt.savefig(OUT_DIR / f"cm_{model_name}_seed{seed}.png", dpi=150)
    plt.close()

    pd.DataFrame({"path": test_ds.df["path"], "label": yt, "prob": pt}).to_csv(
        OUT_DIR / f"preds_{model_name}_seed{seed}.csv", index=False
    )

    return {
        "model": model_name,
        "seed": seed,
        "val_auc": best_val_auc,
        "accuracy": accuracy_score(yt, pred),
        "precision": precision_score(yt, pred, zero_division=0),
        "recall": recall_score(yt, pred, zero_division=0),
        "f1": f1_score(yt, pred, zero_division=0),
        "roc_auc": roc_auc_score(yt, pt),
    }


def main():
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    runs = [run_single(m, s, device) for m in MODELS for s in SEEDS]
    all_df = pd.DataFrame(runs)
    all_df.to_csv(OUT_DIR / "results_all_runs.csv", index=False)

    metrics = ["val_auc", "accuracy", "precision", "recall", "f1", "roc_auc"]
    summary = all_df.groupby("model")[metrics].agg(["mean", "std"])
    summary.to_csv(OUT_DIR / "results_summary.csv")
    print("\n=== SUMMARY ===")
    print(summary.round(4))


if __name__ == "__main__":
    main()
