"""Vision Transformer (ViT-tiny) model builder."""

import timm


def build_vit_tiny(num_classes: int = 2, pretrained: bool = True):
    """Build a pretrained ViT-tiny patch16 224 classifier."""
    return timm.create_model(
        "vit_tiny_patch16_224",
        pretrained=pretrained,
        num_classes=num_classes,
    )
