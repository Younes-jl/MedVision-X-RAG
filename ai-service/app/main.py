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
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel

from app.gradcam_utils import generate_gradcam
from app.models_def import (
    TORCH_AVAILABLE,
    build_model,
    load_checkpoint,
    resolve_model_path,
)

MODEL_NAME = os.getenv("MODEL_NAME", "resnet18")
MODEL_DIR = os.getenv("MODEL_DIR", "models")
ENABLE_GRADCAM = os.getenv("ENABLE_GRADCAM", "true").lower() == "true"
CLASSES = ["NORMAL", "PNEUMONIA"]

state = {
    "model": None,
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


@asynccontextmanager
async def lifespan(_app: FastAPI):
    load_active_model()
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

    with torch.no_grad():
        logits = state["model"](tensor)
        if logits.shape[1] == 1:
            p_pneumonia = float(torch.sigmoid(logits)[0, 0].item())
            cls_idx = 1 if p_pneumonia >= 0.5 else 0
            confidence = p_pneumonia if cls_idx == 1 else (1.0 - p_pneumonia)
        else:
            probs = torch.softmax(logits, dim=1)[0]
            cls_idx = int(probs.argmax().item())
            confidence = float(probs[cls_idx].item())

    heatmap_b64, heatmap_region = (None, "")
    if ENABLE_GRADCAM:
        heatmap_b64, heatmap_region = generate_gradcam(
            state["model"], MODEL_NAME, tensor, img, cls_idx
        )

    state["count"] += 1
    state["ms"] += (time.time() - t0) * 1000.0

    return {
        "prediction": CLASSES[cls_idx],
        "confidence": round(confidence, 4),
        "model": state["info"].get("name", MODEL_NAME),
        "modelVersion": state["info"].get("version", "inconnue"),
        "status": "COMPLETED",
        "heatmapBase64": heatmap_b64,
        "heatmapRegion": heatmap_region,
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
