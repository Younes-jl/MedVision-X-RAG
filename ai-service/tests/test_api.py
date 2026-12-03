"""Automated tests for ai-service FastAPI endpoints (pytest & unittest compatible)."""

import base64
import io
import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image

# Ensure ai-service/ is on sys.path whether run from repo root or ai-service/
AI_SERVICE_DIR = Path(__file__).resolve().parents[1]
if str(AI_SERVICE_DIR) not in sys.path:
    sys.path.insert(0, str(AI_SERVICE_DIR))

from app import main as ai_main  # noqa: E402

client = TestClient(ai_main.app)


def _make_sample_png_base64() -> str:
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color=(120, 120, 120)).save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


class TestAiServiceApi(unittest.TestCase):
    def setUp(self):
        ai_main.state["model"] = None
        ai_main.state["comparison_cnn"] = None
        ai_main.state["comparison_vit"] = None
        ai_main.state["xgboost_model"] = None
        ai_main.state["info"] = {}

    def test_health_responds_when_model_not_loaded(self):
        r = client.get("/api/ai/health")
        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertEqual(body["status"], "MODEL_NOT_LOADED")
        self.assertFalse(body["modelLoaded"])

    def test_model_info_and_metrics_respond(self):
        r_info = client.get("/api/ai/model-info")
        self.assertEqual(r_info.status_code, 200)
        self.assertIn("name", r_info.json())

        r_metrics = client.get("/api/ai/metrics")
        self.assertEqual(r_metrics.status_code, 200)
        m = r_metrics.json()
        for key in ("uptimeSeconds", "predictions", "avgLatencyMs", "errors"):
            self.assertIn(key, m)

    def test_predict_rejects_invalid_base64_and_non_image(self):
        r_bad_b64 = client.post("/api/ai/predict", json={"imageBase64": "not-valid-base64!!!"})
        self.assertEqual(r_bad_b64.status_code, 400)

        not_an_img = base64.b64encode(b"not an image").decode("ascii")
        r_not_img = client.post("/api/ai/predict", json={"imageBase64": not_an_img})
        self.assertEqual(r_not_img.status_code, 400)

    def test_predict_returns_503_for_valid_image_when_model_unloaded(self):
        r = client.post("/api/ai/predict", json={"imageBase64": _make_sample_png_base64()})
        self.assertEqual(r.status_code, 503)

    def test_predict_returns_structured_payload_with_mocked_inference(self):
        ai_main.state["model"] = object()
        mocked_result = {
            "prediction": "PNEUMONIA",
            "confidence": 0.9123,
            "model": "ResNet18",
            "modelVersion": "1.0",
            "status": "COMPLETED",
            "heatmapBase64": None,
            "heatmapRegion": "",
            "modelEvaluations": [
                {"modelName": "CNN", "prediction": "PNEUMONIA", "confidence": 0.9123, "status": "COMPLETED", "message": None},
                {"modelName": "ViT", "prediction": None, "confidence": None, "status": "UNAVAILABLE", "message": "Poids ViT entraînés indisponibles."},
                {"modelName": "XGBoost", "prediction": "NORMAL", "confidence": 0.812, "status": "COMPLETED", "message": None},
            ],
        }
        with patch("app.main.predict_pil", return_value=mocked_result):
            r = client.post("/api/ai/predict", json={"imageBase64": _make_sample_png_base64()})
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertEqual(data["prediction"], "PNEUMONIA")
        self.assertEqual(data["status"], "COMPLETED")
        self.assertEqual(data["modelVersion"], "1.0")
        self.assertEqual(len(data["modelEvaluations"]), 3)
        self.assertEqual(data["modelEvaluations"][1]["status"], "UNAVAILABLE")

    def test_comparison_returns_vit_prediction_when_model_is_loaded(self):
        import numpy as np

        class FakeXGBoost:
            def predict_proba(self, _features):
                return np.asarray([[0.1, 0.9]])

        model = object()
        ai_main.state["model"] = model
        ai_main.state["comparison_cnn"] = model
        ai_main.state["comparison_vit"] = object()
        ai_main.state["xgboost_model"] = FakeXGBoost()
        image = Image.new("RGB", (64, 64), color=(120, 120, 120))

        with patch.object(ai_main, "MODEL_NAME", "legacy_cnn"):
            with patch.object(
                ai_main,
                "_predict_torch_model",
                return_value={"prediction": "NORMAL", "confidence": 0.73},
            ):
                evaluations = ai_main._build_model_evaluations(
                    image,
                    None,
                    {"prediction": "PNEUMONIA", "confidence": 0.7685},
                )

        self.assertEqual([item["modelName"] for item in evaluations], ["CNN", "ViT", "XGBoost"])
        self.assertEqual(evaluations[0]["prediction"], "PNEUMONIA")
        self.assertEqual(evaluations[0]["status"], "COMPLETED")
        self.assertEqual(evaluations[1]["prediction"], "NORMAL")
        self.assertEqual(evaluations[1]["confidence"], 0.73)
        self.assertEqual(evaluations[1]["status"], "COMPLETED")
        self.assertEqual(evaluations[2]["prediction"], "PNEUMONIA")
        self.assertAlmostEqual(evaluations[2]["confidence"], 0.9, places=4)

    def test_lifespan_startup_and_real_xray_decode(self):
        with TestClient(ai_main.app) as lifespan_client:
            r_health = lifespan_client.get("/api/ai/health")
            self.assertEqual(r_health.status_code, 200)
            self.assertEqual(r_health.json()["status"], "MODEL_NOT_LOADED")

            sample_xray = (
                AI_SERVICE_DIR.parent
                / "ai"
                / "datasets"
                / "raw"
                / "test"
                / "PNEUMONIA"
                / "fx43.jpg"
            )
            if sample_xray.is_file():
                b64 = base64.b64encode(sample_xray.read_bytes()).decode("ascii")
                r_pred = lifespan_client.post("/api/ai/predict", json={"imageBase64": b64})
                # Valid JPEG X-ray is decoded without 400 and cleanly returns 503 when model unloaded
                self.assertEqual(r_pred.status_code, 503)

    def test_explain_and_verify_end_to_end(self):
        r_explain = client.post(
            "/api/ai/explain",
            json={
                "prediction": "PNEUMONIA",
                "confidence": 0.91,
                "heatmap_region": "bas droite",
                "noise_level": "gaussian_sigma_0.15",
            },
        )
        self.assertEqual(r_explain.status_code, 200)
        exp_data = r_explain.json()
        self.assertIn("explanation", exp_data)
        self.assertGreaterEqual(len(exp_data["citations"]), 2)
        self.assertGreaterEqual(len(exp_data["references"]), 2)

        r_verify = client.post(
            "/api/ai/verify",
            json={
                "explanation": exp_data["explanation"],
                "references": exp_data["references"],
                "prediction": "PNEUMONIA",
                "confidence": 0.91,
            },
        )
        self.assertEqual(r_verify.status_code, 200)
        ver_data = r_verify.json()
        self.assertEqual(ver_data["verification_status"], "VERIFIED")
        self.assertEqual(ver_data["contradicted_claims"], 0)
        self.assertGreaterEqual(ver_data["faithfulness_score"], 0.75)

        r_bad_verify = client.post(
            "/api/ai/verify",
            json={
                "explanation": "Le modèle confirme une pneumonie avec une confiance de 99.0% [D01].",
                "references": exp_data["references"],
                "prediction": "NORMAL",
                "confidence": 0.62,
            },
        )
        self.assertEqual(r_bad_verify.status_code, 200)
        self.assertEqual(r_bad_verify.json()["verification_status"], "CONTRADICTED")


if __name__ == "__main__":
    unittest.main()
