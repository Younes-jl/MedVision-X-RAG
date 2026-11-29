"""Robustness under noise, Grad-CAM/Rollout stability, occlusion faithfulness & calibration (Phase IA-8/9).

Run from ``ai/`` (after ``03_train_all.py``) or inside Google Colab against
``splits/test.csv`` and saved model checkpoints.
"""

import os
import sys
from pathlib import Path
from typing import Callable, Dict, List

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from PIL import Image, ImageEnhance, ImageFilter
from sklearn.metrics import accuracy_score, roc_auc_score

REPO_ROOT = Path(__file__).resolve().parents[2]
AI_DIR = REPO_ROOT / "ai"
AI_SERVICE_DIR = REPO_ROOT / "ai-service"
for p in (str(AI_DIR), str(AI_SERVICE_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

MODELS = ["cnn", "resnet18", "vit_tiny"]
SPLIT_DIR = Path(os.getenv("SPLIT_DIR", str(AI_DIR / "splits")))
MODEL_DIR = Path(os.getenv("OUT_DIR", str(AI_DIR)))
REPORT_DIR = Path(os.getenv("REPORT_DIR", str(AI_DIR / "artifacts" / "eval_xai")))
MAX_XAI_SAMPLES = int(os.getenv("MAX_XAI_SAMPLES", "100"))
SEED = 42


def compute_brier(y_true: np.ndarray, y_prob: np.ndarray) -> float:
    """Compute Brier score (mean squared probability error)."""
    return float(np.mean((y_prob - y_true) ** 2))


def compute_ece(y_true: np.ndarray, y_prob: np.ndarray, n_bins: int = 10) -> Dict[str, object]:
    """Compute Expected Calibration Error (ECE) and per-bin stats."""
    bin_edges = np.linspace(0.0, 1.0, n_bins + 1)
    ece = 0.0
    bin_confs, bin_accs, bin_counts = [], [], []
    n = max(len(y_true), 1)

    for i in range(n_bins):
        lo, hi = bin_edges[i], bin_edges[i + 1]
        mask = (y_prob >= lo) & (y_prob <= hi if i == n_bins - 1 else y_prob < hi)
        cnt = int(mask.sum())
        bin_counts.append(cnt)
        if cnt == 0:
            bin_confs.append(float((lo + hi) / 2))
            bin_accs.append(0.0)
            continue
        conf_avg = float(y_prob[mask].mean())
        acc_avg = float(y_true[mask].mean())
        ece += (cnt / n) * abs(acc_avg - conf_avg)
        bin_confs.append(conf_avg)
        bin_accs.append(acc_avg)

    return {
        "ece": float(ece),
        "brier": compute_brier(y_true, y_prob),
        "bin_confs": bin_confs,
        "bin_accs": bin_accs,
        "bin_counts": bin_counts,
    }


def spearman_corr(a: np.ndarray, b: np.ndarray) -> float:
    """Compute Spearman rank correlation between two 2D heatmaps without SciPy."""
    a_flat = np.asarray(a, dtype=np.float64).ravel()
    b_flat = np.asarray(b, dtype=np.float64).ravel()
    ra = np.argsort(np.argsort(a_flat)).astype(np.float64)
    rb = np.argsort(np.argsort(b_flat)).astype(np.float64)
    ra -= ra.mean()
    rb -= rb.mean()
    denom = float(np.sqrt((ra ** 2).sum() * (rb ** 2).sum()))
    return float((ra * rb).sum() / denom) if denom > 1e-12 else 0.0


def ssim_2d(a: np.ndarray, b: np.ndarray) -> float:
    """Compute global Structural Similarity Index (SSIM) between two [0, 1] heatmaps."""
    x = np.asarray(a, dtype=np.float64)
    y = np.asarray(b, dtype=np.float64)
    c1, c2 = 0.01 ** 2, 0.03 ** 2
    mx, my = x.mean(), y.mean()
    vx, vy = x.var(), y.var()
    cov = np.mean((x - mx) * (y - my))
    num = (2 * mx * my + c1) * (2 * cov + c2)
    den = (mx ** 2 + my ** 2 + c1) * (vx + vy + c2)
    return float(num / den) if den > 1e-12 else 1.0


def perturb_gaussian_noise(img: Image.Image, sigma: float, rng: np.random.Generator) -> Image.Image:
    arr = np.asarray(img, dtype=np.float32) / 255.0
    noisy = np.clip(arr + rng.normal(0.0, sigma, size=arr.shape), 0.0, 1.0)
    return Image.fromarray((noisy * 255.0).astype(np.uint8))


def perturb_gaussian_blur(img: Image.Image, radius: float, _rng) -> Image.Image:
    return img.filter(ImageFilter.GaussianBlur(radius=radius))


def perturb_brightness(img: Image.Image, factor: float, _rng) -> Image.Image:
    return ImageEnhance.Brightness(img).enhance(factor)


def perturb_contrast(img: Image.Image, factor: float, _rng) -> Image.Image:
    return ImageEnhance.Contrast(img).enhance(factor)


PERTURBATIONS: Dict[str, tuple[List[float], Callable]] = {
    "gaussian_noise": ([0.05, 0.15, 0.30], perturb_gaussian_noise),
    "gaussian_blur": ([1.0, 2.0, 3.0], perturb_gaussian_blur),
    "brightness": ([0.7, 1.3, 1.6], perturb_brightness),
    "contrast": ([0.75, 0.55, 0.35], perturb_contrast),
}


def occlude_image_by_heatmap(
    img: Image.Image,
    heatmap: np.ndarray,
    top_ratio: float = 0.20,
    random_mask: bool = False,
    rng: np.random.Generator = None,
) -> Image.Image:
    """Mask either top-k% salient pixels or random pixels with dataset-mean gray."""
    resized = img.convert("RGB").resize((224, 224))
    arr = np.asarray(resized, dtype=np.uint8).copy()
    n_pixels = heatmap.size
    k = max(1, int(round(top_ratio * n_pixels)))

    if random_mask:
        idx = rng.choice(n_pixels, size=k, replace=False)
        mask = np.zeros(n_pixels, dtype=bool)
        mask[idx] = True
        mask = mask.reshape(heatmap.shape)
    else:
        thresh = np.partition(heatmap.ravel(), -k)[-k]
        mask = heatmap >= thresh

    arr[mask] = [124, 116, 104]
    return Image.fromarray(arr)


def _eval_probabilities(model, df: pd.DataFrame, transform, device, transform_img_fn=None) -> np.ndarray:
    import torch

    probs = []
    model.eval()
    with torch.no_grad():
        for _, row in df.iterrows():
            img = Image.open(row["path"]).convert("RGB")
            if transform_img_fn is not None:
                img = transform_img_fn(img)
            tensor = transform(img).unsqueeze(0).to(device)
            logits = model(tensor)
            if logits.shape[1] == 1:
                p = float(torch.sigmoid(logits)[0, 0].item())
            else:
                p = float(torch.softmax(logits, dim=1)[0, 1].item())
            probs.append(p)
    return np.asarray(probs, dtype=np.float64)


def run_evaluation():
    """Execute calibration, noise robustness, stability, and occlusion faithfulness suite."""
    import torch
    from torchvision import transforms

    from app.gradcam_utils import compute_heatmap_array
    from src.models.architectures import build_model

    test_csv = SPLIT_DIR / "test.csv"
    if not test_csv.is_file():
        raise FileNotFoundError(f"Split introuvable : {test_csv}. Lancez 01_data_split.py d'abord.")

    test_df = pd.read_csv(test_csv)
    y_true = test_df["label"].to_numpy(dtype=int)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    eval_tf = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])

    REPORT_DIR.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(SEED)
    sample_df = test_df.sample(n=min(MAX_XAI_SAMPLES, len(test_df)), random_state=SEED).reset_index(drop=True)

    calibration_rows, noise_rows, xai_rows = [], [], []
    reliability_curves = {}

    for model_name in MODELS:
        ckpt = MODEL_DIR / f"{model_name}_seed42.pt"
        if not ckpt.is_file():
            print(f"[SKIP] Checkpoint absent pour {model_name} : {ckpt}")
            continue

        model = build_model(model_name, num_classes=2, pretrained=False).to(device)
        state_dict = torch.load(ckpt, map_location=device, weights_only=True)
        model.load_state_dict(state_dict)
        model.eval()

        # 1. Clean evaluation + Calibration
        clean_probs = _eval_probabilities(model, test_df, eval_tf, device)
        clean_preds = (clean_probs >= 0.5).astype(int)
        cal = compute_ece(y_true, clean_probs)
        reliability_curves[model_name] = cal
        calibration_rows.append({
            "model": model_name,
            "accuracy": float(accuracy_score(y_true, clean_preds)),
            "roc_auc": float(roc_auc_score(y_true, clean_probs)),
            "ece": cal["ece"],
            "brier": cal["brier"],
        })

        # Clean heatmaps on sample subset for XAI tests
        clean_maps, drop_salient, drop_random = [], [], []
        for _, row in sample_df.iterrows():
            raw_img = Image.open(row["path"]).convert("RGB")
            t = eval_tf(raw_img).unsqueeze(0).to(device)
            with torch.no_grad():
                logits = model(t)
                p_clean = float(torch.softmax(logits, dim=1)[0, 1].item())
                pred_cls = int(p_clean >= 0.5)
            hmap = compute_heatmap_array(model, model_name, t, pred_cls)
            clean_maps.append(hmap)
            if hmap is not None:
                img_sal = occlude_image_by_heatmap(raw_img, hmap, top_ratio=0.20, random_mask=False, rng=rng)
                img_rnd = occlude_image_by_heatmap(raw_img, hmap, top_ratio=0.20, random_mask=True, rng=rng)
                with torch.no_grad():
                    p_sal = float(torch.softmax(model(eval_tf(img_sal).unsqueeze(0).to(device)), dim=1)[0, 1].item())
                    p_rnd = float(torch.softmax(model(eval_tf(img_rnd).unsqueeze(0).to(device)), dim=1)[0, 1].item())
                target_drop_s = (p_clean - p_sal) if pred_cls == 1 else ((1 - p_clean) - (1 - p_sal))
                target_drop_r = (p_clean - p_rnd) if pred_cls == 1 else ((1 - p_clean) - (1 - p_rnd))
                drop_salient.append(target_drop_s)
                drop_random.append(target_drop_r)

        xai_rows.append({
            "model": model_name,
            "mean_conf_drop_salient_20pct": float(np.mean(drop_salient)) if drop_salient else np.nan,
            "mean_conf_drop_random_20pct": float(np.mean(drop_random)) if drop_random else np.nan,
            "faithfulness_delta": float(np.mean(drop_salient) - np.mean(drop_random)) if drop_salient else np.nan,
        })

        # 2. Noise perturbations + Heatmap stability
        for p_name, (levels, fn) in PERTURBATIONS.items():
            for lvl_idx, lvl in enumerate(levels, start=1):
                p_probs = _eval_probabilities(model, test_df, eval_tf, device, lambda im: fn(im, lvl, rng))
                p_preds = (p_probs >= 0.5).astype(int)
                flip_rate = float(np.mean(p_preds != clean_preds))

                spearmans, ssims = [], []
                for idx, row in sample_df.iterrows():
                    base_map = clean_maps[idx]
                    if base_map is None:
                        continue
                    noisy_img = fn(Image.open(row["path"]).convert("RGB"), lvl, rng)
                    t_noisy = eval_tf(noisy_img).unsqueeze(0).to(device)
                    with torch.no_grad():
                        cls_n = int(torch.softmax(model(t_noisy), dim=1)[0].argmax().item())
                    noisy_map = compute_heatmap_array(model, model_name, t_noisy, cls_n)
                    if noisy_map is not None:
                        spearmans.append(spearman_corr(base_map, noisy_map))
                        ssims.append(ssim_2d(base_map, noisy_map))

                noise_rows.append({
                    "model": model_name,
                    "perturbation": p_name,
                    "level_idx": lvl_idx,
                    "level_value": lvl,
                    "accuracy": float(accuracy_score(y_true, p_preds)),
                    "roc_auc": float(roc_auc_score(y_true, p_probs)),
                    "prediction_flip_rate": flip_rate,
                    "heatmap_spearman": float(np.mean(spearmans)) if spearmans else np.nan,
                    "heatmap_ssim": float(np.mean(ssims)) if ssims else np.nan,
                })

    cal_df = pd.DataFrame(calibration_rows)
    noise_df = pd.DataFrame(noise_rows)
    xai_df = pd.DataFrame(xai_rows)

    cal_df.to_csv(REPORT_DIR / "calibration_metrics.csv", index=False)
    noise_df.to_csv(REPORT_DIR / "noise_robustness_results.csv", index=False)
    xai_df.to_csv(REPORT_DIR / "xai_faithfulness_stability.csv", index=False)

    if not cal_df.empty:
        print("\n=== CALIBRATION & CLEAN TEST METRICS ===")
        print(cal_df.to_string(index=False))
        plt.figure(figsize=(6, 6))
        plt.plot([0, 1], [0, 1], "k--", label="Parfaitement calibré")
        for m_name, cal in reliability_curves.items():
            plt.plot(cal["bin_confs"], cal["bin_accs"], marker="o", label=f"{m_name} (ECE={cal['ece']:.3f})")
        plt.xlabel("Probabilité prédite moyenne")
        plt.ylabel("Fréquence positive observée")
        plt.title("Courbe de fiabilité (Calibration)")
        plt.legend()
        plt.tight_layout()
        plt.savefig(REPORT_DIR / "plot_calibration.png", dpi=150)
        plt.close()

    if not noise_df.empty:
        print("\n=== XAI FAITHFULNESS (OCCLUSION 20%) ===")
        print(xai_df.to_string(index=False))
        fig, axes = plt.subplots(2, 2, figsize=(11, 8))
        for ax, p_name in zip(axes.flat, PERTURBATIONS.keys()):
            sub = noise_df[noise_df["perturbation"] == p_name]
            for m_name in sub["model"].unique():
                m_sub = sub[sub["model"] == m_name]
                ax.plot(m_sub["level_idx"], m_sub["roc_auc"], marker="o", label=m_name)
            ax.set_title(f"Robustesse AUC — {p_name}")
            ax.set_xlabel("Niveau de perturbation (1 -> 3)")
            ax.set_ylabel("ROC-AUC")
            ax.set_xticks([1, 2, 3])
            ax.legend()
        plt.tight_layout()
        plt.savefig(REPORT_DIR / "plot_robustness_auc.png", dpi=150)
        plt.close()


if __name__ == "__main__":
    run_evaluation()
