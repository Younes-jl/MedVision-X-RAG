"""Unified model architectures for MedVision AI experiments (IA-3 to IA-6)."""

import torch.nn as nn
from torchvision import models

from src.models.cnn import SimpleCNN
from src.models.vit import build_vit_tiny


class CnnLstm(nn.Module):
    """Hybrid ResNet18 + bidirectional LSTM reading spatial rows as a sequence."""

    def __init__(self, num_classes: int = 2, pretrained: bool = True):
        super().__init__()
        weights = models.ResNet18_Weights.IMAGENET1K_V1 if pretrained else None
        backbone_base = models.resnet18(weights=weights)
        self.backbone = nn.Sequential(*list(backbone_base.children())[:-2])
        self.lstm = nn.LSTM(512, 128, batch_first=True, bidirectional=True)
        self.head = nn.Sequential(nn.Dropout(0.3), nn.Linear(256, num_classes))

    def forward(self, x):
        feats = self.backbone(x)                  # (B, 512, 7, 7)
        seq = feats.mean(dim=3).permute(0, 2, 1)  # (B, 7, 512)
        out, _ = self.lstm(seq)                   # (B, 7, 256)
        return self.head(out.mean(dim=1))


def build_resnet18(num_classes: int = 2, pretrained: bool = True):
    """Build a ResNet18 classifier with a custom head."""
    weights = models.ResNet18_Weights.IMAGENET1K_V1 if pretrained else None
    model = models.resnet18(weights=weights)
    model.fc = nn.Linear(model.fc.in_features, num_classes)
    return model


def build_model(name: str, num_classes: int = 2, pretrained: bool = True):
    """Instantiate a model architecture by registry name."""
    builders = {
        "cnn": lambda: SimpleCNN(num_classes=num_classes),
        "resnet18": lambda: build_resnet18(num_classes=num_classes, pretrained=pretrained),
        "vit_tiny": lambda: build_vit_tiny(num_classes=num_classes, pretrained=pretrained),
        "cnn_lstm": lambda: CnnLstm(num_classes=num_classes, pretrained=pretrained),
    }
    if name not in builders:
        raise ValueError(f"Unknown model '{name}'. Expected one of {list(builders)}")
    return builders[name]()
