"""MedVision AI FastAPI inference microservice (Phase IA-10 + T32 + IA-13)."""

import base64
import binascii
import importlib.util
import io
import json
import os
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
import numpy as np
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel

from app.gradcam_utils import generate_gradcam
from app.models_def import (
    TORCH_AVAILABLE,
    build_model,
    build_vit_comparison_model,
    load_checkpoint,
    resolve_model_path,
)

MODEL_NAME = os.getenv("MODEL_NAME", "resnet18")
MODEL_DIR = os.getenv("MODEL_DIR", "models")
CNN_MODEL_PATH = os.getenv("CNN_MODEL_PATH", "")
VIT_MODEL_PATH = os.getenv("VIT_MODEL_PATH", os.path.join(MODEL_DIR, "vit_best_model.pth"))
XGBOOST_MODEL_PATH = os.getenv("XGBOOST_MODEL_PATH", "")
DENSENET121_MODEL_PATH = os.getenv(
    "DENSENET121_MODEL_PATH",
    os.path.join(MODEL_DIR, "densenet", "densenet121_best_model.pth"),
)
RESNET50_MODEL_PATH = os.getenv(
    "RESNET50_MODEL_PATH",
    os.path.join(MODEL_DIR, "resnet", "resnet50_best_model.pth"),
)
XGBOOST_THRESHOLD = float(os.getenv("XGBOOST_THRESHOLD", "0.79"))
ENABLE_GRADCAM = os.getenv("ENABLE_GRADCAM", "true").lower() == "true"
CLASSES = ["NORMAL", "PNEUMONIA"]

state = {
    "model": None,
    "comparison_cnn": None,
    "comparison_vit": None,
    "xgboost_model": None,
    "densenet121_model": None,
    "resnet50_model": None,
    "info": {},
    "count": 0,
    "ms": 0.0,
    "errors": 0,
    "start": time.time(),
}


def _build_transform():
    if not TORCH_AVAILABLE:
        return None
    from torchvision import transforms

    return transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])


_tf = _build_transform()


def load_active_model():
    """Attempt to load the configured model checkpoint and metadata into ``state``."""
    state["model"] = None
    state["info"] = {}

    info_path = os.path.join(MODEL_DIR, "model_info.json")
    if os.path.isfile(info_path):
        with open(info_path, "r", encoding="utf-8") as handle:
            state["info"] = json.load(handle)

    if not TORCH_AVAILABLE:
        return

    ckpt_path = resolve_model_path(MODEL_DIR, MODEL_NAME)
    if ckpt_path is None:
        return

    model = build_model(MODEL_NAME)
    state["model"] = load_checkpoint(model, ckpt_path, device="cpu")


def load_comparison_models():
    state["comparison_cnn"] = None
    state["comparison_vit"] = None
    state["xgboost_model"] = None
    state["densenet121_model"] = None
    state["resnet50_model"] = None

    if MODEL_NAME in ("cnn", "legacy_cnn") and state["model"] is not None:
        state["comparison_cnn"] = state["model"]
    elif TORCH_AVAILABLE:
        cnn_path = CNN_MODEL_PATH or resolve_model_path(MODEL_DIR, "legacy_cnn")
        if cnn_path and os.path.isfile(cnn_path):
            cnn_model = build_model("legacy_cnn")
            state["comparison_cnn"] = load_checkpoint(cnn_model, cnn_path, device="cpu")

    if TORCH_AVAILABLE and os.path.isfile(VIT_MODEL_PATH):
        vit_model = build_vit_comparison_model()
        state["comparison_vit"] = load_checkpoint(
            vit_model, VIT_MODEL_PATH, device="cpu", mmap=True
        )

    if XGBOOST_MODEL_PATH and os.path.isfile(XGBOOST_MODEL_PATH):
        import xgboost

        xgboost_model = xgboost.XGBClassifier()
        xgboost_model.load_model(XGBOOST_MODEL_PATH)
        state["xgboost_model"] = xgboost_model

    if TORCH_AVAILABLE and os.path.isfile(DENSENET121_MODEL_PATH):
        try:
            densenet_model = build_model("densenet121")
            state["densenet121_model"] = load_checkpoint(
                densenet_model, DENSENET121_MODEL_PATH, device="cpu"
            )
            print("DenseNet121 chargé avec succès.")
        except Exception as exc:
            state["densenet121_model"] = None
            print(f"Impossible de charger DenseNet121 : {exc}")

    if TORCH_AVAILABLE and os.path.isfile(RESNET50_MODEL_PATH):
        try:
            resnet_model = build_model("resnet50")
            state["resnet50_model"] = load_checkpoint(
                resnet_model, RESNET50_MODEL_PATH, device="cpu"
            )
            print("ResNet50 chargé avec succès.")
        except Exception as exc:
            state["resnet50_model"] = None
            print(f"Impossible de charger ResNet50 : {exc}")


def preload_rag_resources():
    """Warm up embedding model and ChromaDB collection at startup."""
    try:
        from app.rag import get_collection, load_embedding_model

        load_embedding_model()
        get_collection()
    except Exception as exc:
        print(f"Préchargement RAG ignoré au démarrage : {exc}")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    load_active_model()
    load_comparison_models()
    preload_rag_resources()
    registered = False
    eureka_module = None
    eureka_url = os.getenv("EUREKA_URL")
    if eureka_url:
        import py_eureka_client.eureka_client as eureka

        eureka_module = eureka
        await eureka.init_async(
            eureka_server=eureka_url,
            app_name="ai-service",
            instance_port=int(os.getenv("PORT", "8000")),
            instance_host=os.getenv("HOST_NAME", "localhost"),
        )
        registered = True
    try:
        yield
    finally:
        if registered and eureka_module is not None:
            await eureka_module.stop_async()


app = FastAPI(title="MedVision AI - service IA", lifespan=lifespan)


class PredictIn(BaseModel):
    imageBase64: str


class ExplainIn(BaseModel):
    prediction: str
    confidence: float
    heatmap_region: str = ""
    noise_level: str = "none"


class VerifyIn(BaseModel):
    explanation: str
    references: list = []
    prediction: str
    confidence: float


def _predict_torch_model(model, tensor):
    import torch

    with torch.no_grad():
        logits = model(tensor)
        if logits.shape[1] == 1:
            pneumonia_probability = float(torch.sigmoid(logits)[0, 0].item())
            class_index = 1 if pneumonia_probability >= 0.5 else 0
            confidence = pneumonia_probability if class_index == 1 else 1.0 - pneumonia_probability
        else:
            probabilities = torch.softmax(logits, dim=1)[0]
            class_index = int(probabilities.argmax().item())
            pneumonia_probability = float(probabilities[1].item())
            confidence = float(probabilities[class_index].item())

    return {
        "prediction": CLASSES[class_index],
        "confidence": round(confidence, 4),
        "class_index": class_index,
        "pneumonia_probability": pneumonia_probability,
    }


def _build_model_evaluations(img, tensor, primary_result):
    evaluations = []

    cnn_model = state["comparison_cnn"]
    if cnn_model is None:
        evaluations.append({
            "modelName": "CNN",
            "prediction": None,
            "confidence": None,
            "status": "UNAVAILABLE",
            "message": "Poids CNN entraînés indisponibles.",
        })
    else:
        cnn_result = (
            primary_result
            if cnn_model is state["model"] and MODEL_NAME in ("cnn", "legacy_cnn")
            else _predict_torch_model(cnn_model, tensor)
        )
        evaluations.append({
            "modelName": "CNN",
            "prediction": cnn_result["prediction"],
            "confidence": cnn_result["confidence"],
            "status": "COMPLETED",
            "message": None,
        })

    vit_model = state["comparison_vit"]
    if vit_model is None:
        evaluations.append({
            "modelName": "ViT",
            "prediction": None,
            "confidence": None,
            "status": "UNAVAILABLE",
            "message": "Poids ViT entraînés indisponibles.",
        })
    else:
        vit_result = _predict_torch_model(vit_model, tensor)
        evaluations.append({
            "modelName": "ViT",
            "prediction": vit_result["prediction"],
            "confidence": vit_result["confidence"],
            "status": "COMPLETED",
            "message": None,
        })

    xgboost_model = state["xgboost_model"]
    if xgboost_model is None:
        evaluations.append({
            "modelName": "XGBoost",
            "prediction": None,
            "confidence": None,
            "status": "UNAVAILABLE",
            "message": "Modèle XGBoost non configuré.",
        })
    else:
        from skimage.feature import hog

        grayscale = img.convert("L").resize((96, 96))
        pixels = np.asarray(grayscale, dtype=np.float32) / 255.0
        features = hog(
            pixels,
            orientations=9,
            pixels_per_cell=(8, 8),
            cells_per_block=(2, 2),
            block_norm="L2-Hys",
            feature_vector=True,
        ).reshape(1, -1).astype(np.float32)
        pneumonia_probability = float(xgboost_model.predict_proba(features)[0][1])
        prediction = "PNEUMONIA" if pneumonia_probability >= XGBOOST_THRESHOLD else "NORMAL"
        confidence = pneumonia_probability if prediction == "PNEUMONIA" else 1.0 - pneumonia_probability
        evaluations.append({
            "modelName": "XGBoost",
            "prediction": prediction,
            "confidence": round(confidence, 4),
            "status": "COMPLETED",
            "message": None,
        })

    densenet_model = state["densenet121_model"]
    if densenet_model is None:
        evaluations.append({
            "modelName": "DenseNet121",
            "prediction": None,
            "confidence": None,
            "status": "UNAVAILABLE",
            "message": "Poids DenseNet121 indisponibles.",
        })
    else:
        try:
            densenet_result = _predict_torch_model(densenet_model, tensor)
            evaluations.append({
                "modelName": "DenseNet121",
                "prediction": densenet_result["prediction"],
                "confidence": densenet_result["confidence"],
                "status": "COMPLETED",
                "message": None,
            })
        except Exception as exc:
            evaluations.append({
                "modelName": "DenseNet121",
                "prediction": None,
                "confidence": None,
                "status": "UNAVAILABLE",
                "message": f"Erreur d'inférence DenseNet121 : {exc}",
            })

    resnet_model = state["resnet50_model"]
    if resnet_model is None:
        evaluations.append({
            "modelName": "ResNet50",
            "prediction": None,
            "confidence": None,
            "status": "UNAVAILABLE",
            "message": "Poids ResNet50 indisponibles.",
        })
    else:
        try:
            resnet_result = _predict_torch_model(resnet_model, tensor)
            evaluations.append({
                "modelName": "ResNet50",
                "prediction": resnet_result["prediction"],
                "confidence": resnet_result["confidence"],
                "status": "COMPLETED",
                "message": None,
            })
        except Exception as exc:
            evaluations.append({
                "modelName": "ResNet50",
                "prediction": None,
                "confidence": None,
                "status": "UNAVAILABLE",
                "message": f"Erreur d'inférence ResNet50 : {exc}",
            })

    return evaluations


def decode_base64_image(raw_b64: str) -> Image.Image:
    """Decode a base64 string (with optional data-URI prefix) into an RGB PIL image."""
    payload = raw_b64.split(",", 1)[1] if raw_b64.startswith("data:") and "," in raw_b64 else raw_b64
    try:
        raw_bytes = base64.b64decode(payload, validate=True)
    except (binascii.Error, ValueError):
        state["errors"] += 1
        raise HTTPException(status_code=400, detail="Encodage base64 invalide")
    return decode_image_bytes(raw_bytes)


def decode_image_bytes(raw_bytes: bytes) -> Image.Image:
    """Decode raw image bytes into an RGB PIL image, raising 400 on invalid input."""
    try:
        img = Image.open(io.BytesIO(raw_bytes))
        img.verify()
        return Image.open(io.BytesIO(raw_bytes)).convert("RGB")
    except (UnidentifiedImageError, OSError, ValueError):
        state["errors"] += 1
        raise HTTPException(status_code=400, detail="Image invalide")


def predict_pil(img: Image.Image) -> dict:
    """Run inference (and optional Grad-CAM) on a decoded RGB image."""
    if state["model"] is None:
        raise HTTPException(status_code=503, detail="Modèle non chargé")
    if not TORCH_AVAILABLE or _tf is None:
        raise HTTPException(status_code=503, detail="PyTorch non disponible")

    import torch

    t0 = time.time()
    tensor = _tf(img).unsqueeze(0)

    primary_result = _predict_torch_model(state["model"], tensor)

    heatmap_b64, heatmap_region = (None, "")
    if ENABLE_GRADCAM:
        heatmap_b64, heatmap_region = generate_gradcam(
            state["model"], MODEL_NAME, tensor, img, primary_result["class_index"]
        )

    model_evaluations = _build_model_evaluations(img, tensor, primary_result)
    state["count"] += 1
    state["ms"] += (time.time() - t0) * 1000.0

    return {
        "prediction": primary_result["prediction"],
        "confidence": primary_result["confidence"],
        "model": state["info"].get("name", MODEL_NAME),
        "modelVersion": state["info"].get("version", "inconnue"),
        "status": "COMPLETED",
        "heatmapBase64": heatmap_b64,
        "heatmapRegion": heatmap_region,
        "modelEvaluations": model_evaluations,
    }


@app.post("/api/ai/predict")
def predict(body: PredictIn):
    """Predict pneumonia from a base64-encoded chest X-ray image."""
    img = decode_base64_image(body.imageBase64)
    return predict_pil(img)


def _has_multipart() -> bool:
    return (
        importlib.util.find_spec("multipart") is not None
        or importlib.util.find_spec("python_multipart") is not None
    )


if _has_multipart():

    @app.post("/api/ai/predict-file")
    async def predict_file(file: UploadFile = File(...)):
        """Predict pneumonia from an uploaded image file (multipart/form-data)."""
        return predict_pil(decode_image_bytes(await file.read()))

else:

    @app.post("/api/ai/predict-file")
    async def predict_file_raw(request: Request):
        """Fallback raw-body image upload endpoint when python-multipart is absent."""
        raw = await request.body()
        if not raw:
            raise HTTPException(
                status_code=503,
                detail="Installez python-multipart pour l'upload multipart/form-data",
            )
        return predict_pil(decode_image_bytes(raw))


@app.get("/api/ai/health")
def health():
    """Return service and model readiness status."""
    ok = state["model"] is not None
    return {
        "status": "UP" if ok else "MODEL_NOT_LOADED",
        "modelLoaded": ok,
        "modelName": MODEL_NAME,
        "torchAvailable": TORCH_AVAILABLE,
    }


@app.get("/api/ai/model-info")
def model_info():
    """Return active model metadata."""
    return {"name": state["info"].get("name", MODEL_NAME), **state["info"]}


@app.get("/api/ai/metrics")
def metrics():
    """Return basic runtime inference metrics."""
    n = max(state["count"], 1)
    return {
        "uptimeSeconds": int(time.time() - state["start"]),
        "predictions": state["count"],
        "avgLatencyMs": round(state["ms"] / n, 1) if state["count"] > 0 else 0.0,
        "errors": state["errors"],
    }


@app.post("/api/ai/explain")
def explain(body: ExplainIn):
    """Generate a RAG-backed explanation if the RAG pipeline module is configured."""
    try:
        from app.rag_pipeline import generate_explanation
    except ImportError:
        raise HTTPException(
            status_code=503,
            detail="Module RAG/LLM non encore configuré (Priorité 3)",
        )
    return generate_explanation(body.model_dump())


@app.post("/api/ai/verify")
def verify(body: VerifyIn):
    """Verify explanation claims with NLI if the verifier module is configured."""
    try:
        from app.verifier import verify_explanation
    except ImportError:
        raise HTTPException(
            status_code=503,
            detail="Module de vérification NLI non encore configuré (Priorité 3)",
        )
    return verify_explanation(body.model_dump())
