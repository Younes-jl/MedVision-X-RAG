"""Grad-CAM heatmap and dominant-region extraction for ai-service."""

import base64
import io
from typing import Optional, Tuple

import numpy as np
from PIL import Image


def describe_peak_region(heatmap: np.ndarray) -> str:
    """Return an image-relative grid description (vertical + horizontal) of the peak activation."""
    row, col = np.unravel_index(int(np.argmax(heatmap)), heatmap.shape)
    height, width = heatmap.shape

    if row < height / 3:
        vertical = "haut"
    elif row < 2 * height / 3:
        vertical = "milieu"
    else:
        vertical = "bas"

    if col < width / 3:
        horizontal = "gauche"
    elif col < 2 * width / 3:
        horizontal = "centre"
    else:
        horizontal = "droite"

    return f"{vertical} {horizontal}"


def _resolve_target_layer(model, model_name: str):
    """Select the target convolutional layer for Grad-CAM based on architecture."""
    if model_name in ("cnn", "legacy_cnn"):
        return model.features[14]
    if model_name == "resnet18":
        return model.layer4[-1]
    if model_name == "cnn_lstm":
        return model.backbone[-1][-1]
    return None


def generate_gradcam(
    model,
    model_name: str,
    image_tensor,
    original_image: Image.Image,
    predicted_class_idx: int,
) -> Tuple[Optional[str], str]:
    """Compute a base64 PNG Grad-CAM overlay and its peak region label.

    Returns ``(None, "")`` if the architecture has no spatial conv target layer
    or if Grad-CAM computation fails.
    """
    import matplotlib.pyplot as plt
    import torch
    import torch.nn.functional as F

    target_layer = _resolve_target_layer(model, model_name)
    if target_layer is None:
        return None, ""

    activations = {}

    def _forward_hook(_module, _inputs, output):
        activations["value"] = output

    hook = target_layer.register_forward_hook(_forward_hook)
    try:
        model.zero_grad(set_to_none=True)
        with torch.backends.cudnn.flags(enabled=False):
            logits = model(image_tensor)
            if logits.shape[1] == 1:
                score = logits[0, 0] if predicted_class_idx == 1 else -logits[0, 0]
            else:
                score = logits[0, predicted_class_idx]
            feature_maps = activations["value"]
            gradients = torch.autograd.grad(outputs=score, inputs=feature_maps)[0]

        weights = gradients.mean(dim=(2, 3), keepdim=True)
        cam = F.relu((weights * feature_maps).sum(dim=1))
        cam = F.interpolate(
            cam.unsqueeze(1),
            size=(224, 224),
            mode="bilinear",
            align_corners=False,
        )[0, 0]
        cam = cam - cam.min()
        cam = cam / (cam.max() + 1e-8)
        heatmap = cam.detach().cpu().numpy()
    except Exception:
        return None, ""
    finally:
        hook.remove()

    region = describe_peak_region(heatmap)
    resized = original_image.convert("RGB").resize((224, 224))
    colored = (plt.colormaps["jet"](heatmap)[:, :, :3] * 255).astype(np.uint8)
    overlay = Image.blend(resized, Image.fromarray(colored), alpha=0.4)

    buf = io.BytesIO()
    overlay.save(buf, format="PNG")
    encoded = base64.b64encode(buf.getvalue()).decode("ascii")
    return encoded, region
