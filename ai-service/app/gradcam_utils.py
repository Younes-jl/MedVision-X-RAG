"""Grad-CAM & ViT Attention Rollout heatmap extraction for ai-service and evaluation scripts."""

import base64
import io
import math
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


def _normalize_cam_to_224(cam_2d) -> np.ndarray:
    """Upsample a (H, W) or (1, 1, H, W) tensor to (224, 224) and normalize to [0, 1]."""
    import torch.nn.functional as F

    if cam_2d.ndim == 2:
        cam_4d = cam_2d.unsqueeze(0).unsqueeze(0)
    elif cam_2d.ndim == 3:
        cam_4d = cam_2d.unsqueeze(1)
    else:
        cam_4d = cam_2d

    resized = F.interpolate(cam_4d, size=(224, 224), mode="bilinear", align_corners=False)[0, 0]
    resized = resized - resized.min()
    resized = resized / (resized.max() + 1e-8)
    return resized.detach().cpu().numpy()


def _compute_vit_attention_rollout(model, image_tensor) -> Optional[np.ndarray]:
    """Compute Abnar & Zuidema (2020) Attention Rollout heatmap for timm ViT models."""
    import torch

    blocks = getattr(model, "blocks", None)
    if not blocks:
        return None

    attentions = []
    hooks = []
    prev_fused = []

    for blk in blocks:
        attn = getattr(blk, "attn", None)
        attn_drop = getattr(attn, "attn_drop", None) if attn is not None else None
        if attn is None or attn_drop is None:
            continue

        if hasattr(attn, "fused_attn"):
            prev_fused.append((attn, attn.fused_attn))
            attn.fused_attn = False

        def _capture_attn(_module, inputs):
            # Capture pre-dropout attention probabilities (inputs[0]) with shape (B, H, N, N)
            if inputs and len(inputs) > 0:
                attentions.append(inputs[0].detach())

        hooks.append(attn_drop.register_forward_pre_hook(_capture_attn))

    try:
        with torch.no_grad():
            _ = model(image_tensor)
    finally:
        for h in hooks:
            h.remove()
        for attn, val in prev_fused:
            attn.fused_attn = val

    if not attentions:
        return None

    n_tokens = attentions[0].shape[-1]
    eye = torch.eye(n_tokens, device=attentions[0].device, dtype=attentions[0].dtype)
    rollout = eye.clone()

    for attn_tensor in attentions:
        # Average attention heads across batch item 0 -> (N, N)
        attn_heads_mean = attn_tensor[0].mean(dim=0)
        aug = 0.5 * attn_heads_mean + 0.5 * eye
        aug = aug / (aug.sum(dim=-1, keepdim=True) + 1e-8)
        rollout = aug @ rollout

    num_prefix = getattr(model, "num_prefix_tokens", 1)
    patch_scores = rollout[0, num_prefix:]
    grid_size = int(math.isqrt(patch_scores.numel()))
    if grid_size * grid_size != patch_scores.numel() or grid_size == 0:
        return None

    heatmap_2d = patch_scores.reshape(grid_size, grid_size)
    return _normalize_cam_to_224(heatmap_2d)


def compute_heatmap_array(
    model,
    model_name: str,
    image_tensor,
    predicted_class_idx: int,
) -> Optional[np.ndarray]:
    """Compute a normalized (224, 224) float32 attribution map in [0, 1].

    Uses Grad-CAM for CNN/ResNet/CNN-LSTM architectures and Attention Rollout
    for Vision Transformers (``vit_tiny``).
    """
    import torch
    import torch.nn.functional as F

    if model_name == "vit_tiny":
        try:
            return _compute_vit_attention_rollout(model, image_tensor)
        except Exception:
            return None

    target_layer = _resolve_target_layer(model, model_name)
    if target_layer is None:
        return None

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
        return _normalize_cam_to_224(cam)
    except Exception:
        return None
    finally:
        hook.remove()


def render_heatmap_overlay(original_image: Image.Image, heatmap: np.ndarray) -> str:
    """Blend a (224, 224) heatmap over an RGB image and return a PNG base64 string."""
    import matplotlib.pyplot as plt

    resized = original_image.convert("RGB").resize((224, 224))
    colored = (plt.colormaps["jet"](heatmap)[:, :, :3] * 255).astype(np.uint8)
    overlay = Image.blend(resized, Image.fromarray(colored), alpha=0.4)

    buf = io.BytesIO()
    overlay.save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


def generate_gradcam(
    model,
    model_name: str,
    image_tensor,
    original_image: Image.Image,
    predicted_class_idx: int,
) -> Tuple[Optional[str], str]:
    """Compute a base64 PNG Grad-CAM/Rollout overlay and its peak region label."""
    heatmap = compute_heatmap_array(model, model_name, image_tensor, predicted_class_idx)
    if heatmap is None:
        return None, ""
    return render_heatmap_overlay(original_image, heatmap), describe_peak_region(heatmap)
