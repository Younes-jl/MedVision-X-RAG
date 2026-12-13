"""Model definitions and checkpoint loading helpers for ai-service."""

from pathlib import Path
from typing import Optional

try:
    import torch
    import torch.nn as nn
    from torchvision import models

    TORCH_AVAILABLE = True
except ImportError:  # pragma: no cover - handled gracefully when torch is absent
    torch = None
    nn = None
    models = None
    TORCH_AVAILABLE = False


def _require_torch():
    if not TORCH_AVAILABLE:
        raise RuntimeError("PyTorch is not installed in this Python environment.")


if TORCH_AVAILABLE:

    class _BaseConvCNN(nn.Module):
        """Shared 4-block CNN backbone matching both legacy and 2-class checkpoints."""

        def __init__(self, num_classes: int, dropout: float):
            super().__init__()
            self.features = nn.Sequential(
                nn.Conv2d(3, 32, kernel_size=3, padding=1),
                nn.BatchNorm2d(32),
                nn.ReLU(),
                nn.MaxPool2d(2),
                nn.Conv2d(32, 64, kernel_size=3, padding=1),
                nn.BatchNorm2d(64),
                nn.ReLU(),
                nn.MaxPool2d(2),
                nn.Conv2d(64, 128, kernel_size=3, padding=1),
                nn.BatchNorm2d(128),
                nn.ReLU(),
                nn.MaxPool2d(2),
                nn.Conv2d(128, 256, kernel_size=3, padding=1),
                nn.BatchNorm2d(256),
                nn.ReLU(),
                nn.MaxPool2d(2),
            )
            self.classifier = nn.Sequential(
                nn.AdaptiveAvgPool2d((1, 1)),
                nn.Flatten(),
                nn.Dropout(dropout),
                nn.Linear(256, num_classes),
            )

        def forward(self, x):
            return self.classifier(self.features(x))

    class SimpleCNN(_BaseConvCNN):
        """Two-class CNN baseline (Phase IA-3)."""

        def __init__(self):
            super().__init__(num_classes=2, dropout=0.3)

    class LegacyChestXrayCNN(_BaseConvCNN):
        """One-logit CNN compatible with existing ``best_model.pth`` checkpoints."""

        def __init__(self):
            super().__init__(num_classes=1, dropout=0.5)

    class CnnLstm(nn.Module):
        """Hybrid ResNet18 + bidirectional LSTM classifier (Phase IA-6)."""

        def __init__(self):
            super().__init__()
            backbone_base = models.resnet18(weights=None)
            self.backbone = nn.Sequential(*list(backbone_base.children())[:-2])
            self.lstm = nn.LSTM(512, 128, batch_first=True, bidirectional=True)
            self.head = nn.Sequential(nn.Dropout(0.3), nn.Linear(256, 2))

        def forward(self, x):
            feats = self.backbone(x)
            seq = feats.mean(dim=3).permute(0, 2, 1)
            out, _ = self.lstm(seq)
            return self.head(out.mean(dim=1))


def build_model(name: str):
    """Build an uninitialized PyTorch model matching ``name``."""
    _require_torch()
    if name == "resnet18":
        model = models.resnet18(weights=None)
        model.fc = nn.Linear(model.fc.in_features, 2)
        return model
    if name == "densenet121":
        model = models.densenet121(weights=None)
        model.classifier = nn.Linear(model.classifier.in_features, 2)
        return model
    if name == "resnet50":
        model = models.resnet50(weights=None)
        model.fc = nn.Linear(model.fc.in_features, 2)
        return model
    if name == "cnn":
        return SimpleCNN()
    if name == "legacy_cnn":
        return LegacyChestXrayCNN()
    if name == "cnn_lstm":
        return CnnLstm()
    if name == "vit_tiny":
        import timm

        return timm.create_model("vit_tiny_patch16_224", pretrained=False, num_classes=2)
    raise ValueError(f"Modèle inconnu : {name}")


def build_vit_comparison_model():
    """Build the ViT-B/16 architecture used by the comparison checkpoint."""
    _require_torch()
    model = models.vit_b_16(weights=None)
    model.heads.head = nn.Linear(model.heads.head.in_features, 2)
    return model


def resolve_model_path(model_dir: str, model_name: str) -> Optional[Path]:
    """Find the checkpoint file for ``model_name`` inside ``model_dir``."""
    base = Path(model_dir)
    candidates = [
        base / f"{model_name}_seed42.pt",
        base / f"{model_name}.pt",
        base / f"{model_name}_best_model.pth",
        base / model_name / f"{model_name}_best_model.pth",
        base / f"{model_name}.pth",
    ]
    if model_name == "legacy_cnn":
        candidates.extend([base / "best_model.pth", base / "cnn_best_model.pth"])

    for candidate in candidates:
        if candidate.is_file():
            return candidate
    return None


def load_checkpoint(model, path: Path, device: str = "cpu", mmap: bool = False):
    """Load a raw or wrapped state dict, optionally memory-mapping large checkpoints."""
    _require_torch()
    try:
        payload = torch.load(path, map_location=device, weights_only=True, mmap=mmap)
    except TypeError:
        try:
            payload = torch.load(path, map_location=device, weights_only=True)
        except TypeError:
            payload = torch.load(path, map_location=device)
    state_dict = payload["model_state_dict"] if isinstance(payload, dict) and "model_state_dict" in payload else payload
    model.load_state_dict(state_dict)
    return model.eval()
