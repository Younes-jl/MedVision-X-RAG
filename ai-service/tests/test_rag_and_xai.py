"""Unit tests for RAG retrieval metrics, NLI verifier, XAI metrics, and Grad-CAM helpers."""

import importlib.util
import os
import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import numpy as np
from PIL import Image

REPO_ROOT = Path(__file__).resolve().parents[2]
AI_SERVICE_DIR = REPO_ROOT / "ai-service"
if str(AI_SERVICE_DIR) not in sys.path:
    sys.path.insert(0, str(AI_SERVICE_DIR))

from app.gradcam_utils import describe_peak_region  # noqa: E402
from app.rag import HybridMedicalRetriever  # noqa: E402
from app.rag_pipeline import _call_optional_llm, generate_explanation  # noqa: E402
from app.verifier import verify_explanation  # noqa: E402


def _load_script_module(script_name: str, module_name: str):
    path = REPO_ROOT / "ai" / "scripts" / script_name
    spec = importlib.util.spec_from_file_location(module_name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class TestRagAndXaiModules(unittest.TestCase):
    def test_ollama_provider_uses_native_chat_api_without_api_key(self):
        response = Mock()
        response.json.return_value = {"message": {"content": "Explication Ollama."}}
        references = [{"id": "D01", "title": "Référence", "text": "Donnée clinique"}]

        with patch.dict(
            os.environ,
            {
                "LLM_PROVIDER": "ollama",
                "LLM_API_KEY": "",
                "LLM_BASE_URL": "http://ollama:11434",
                "LLM_MODEL": "qwen3:4b",
            },
            clear=True,
        ):
            with patch("app.rag_pipeline.httpx.post", return_value=response) as post:
                explanation = _call_optional_llm("PNEUMONIA", 0.9, "", "none", references)

        self.assertEqual(explanation, "Explication Ollama.")
        args, kwargs = post.call_args
        self.assertEqual(args[0], "http://ollama:11434/api/chat")
        self.assertEqual(kwargs["headers"], {})
        self.assertEqual(kwargs["json"]["model"], "qwen3:4b")
        self.assertEqual(
            [message["role"] for message in kwargs["json"]["messages"]],
            ["system", "user"],
        )
        self.assertFalse(kwargs["json"]["think"])
        self.assertEqual(kwargs["json"]["options"]["temperature"], 0.1)
        self.assertEqual(kwargs["json"]["options"]["num_predict"], 250)

    def test_ollama_provider_skips_generation_without_references(self):
        with patch.dict(
            os.environ,
            {
                "LLM_PROVIDER": "ollama",
                "LLM_BASE_URL": "http://ollama:11434",
                "LLM_MODEL": "qwen3:4b",
            },
            clear=True,
        ):
            with patch("app.rag_pipeline.httpx.post") as post:
                explanation = _call_optional_llm("PNEUMONIA", 0.9, "", "none", [])

        self.assertIsNone(explanation)
        post.assert_not_called()

    def test_hybrid_retriever_returns_expected_top_docs(self):
        retriever = HybridMedicalRetriever()
        res_pneu = retriever.search("consolidation alvéolaire bronchogramme aérique", top_k=3, mode="hybrid")
        self.assertEqual(len(res_pneu), 3)
        self.assertEqual(res_pneu[0]["id"], "D01")

        res_vit = retriever.search("Vision Transformer Attention Rollout patchs token CLS", top_k=3, mode="bm25")
        self.assertEqual(res_vit[0]["id"], "D08")

    def test_rag_pipeline_normal_uncertain_and_noisy_case(self):
        out = generate_explanation({
            "prediction": "NORMAL",
            "confidence": 0.64,
            "heatmap_region": "haut gauche",
            "noise_level": "contrast_0.35",
        })
        self.assertEqual(out["prediction"], "NORMAL")
        self.assertIn("D09", out["citations"])
        self.assertIn("D16", out["citations"])
        ver = verify_explanation({
            "explanation": out["explanation"],
            "references": out["references"],
            "prediction": "NORMAL",
            "confidence": 0.64,
        })
        self.assertEqual(ver["contradicted_claims"], 0)
        self.assertEqual(ver["verification_status"], "VERIFIED")

    def test_describe_peak_region_zones(self):
        hmap = np.zeros((9, 9), dtype=np.float32)
        hmap[7, 7] = 1.0
        self.assertEqual(describe_peak_region(hmap), "bas droite")

        hmap_tl = np.zeros((9, 9), dtype=np.float32)
        hmap_tl[1, 1] = 1.0
        self.assertEqual(describe_peak_region(hmap_tl), "haut gauche")

    def test_noise_calibration_and_xai_metrics_from_script_04(self):
        mod04 = _load_script_module("04_gradcam_noise.py", "script04")
        y = np.array([0, 0, 1, 1])
        p_perfect = np.array([0.05, 0.05, 0.95, 0.95])
        cal = mod04.compute_ece(y, p_perfect, n_bins=5)
        self.assertLess(cal["ece"], 0.06)
        self.assertLess(cal["brier"], 0.01)

        a = np.linspace(0.0, 1.0, 100).reshape(10, 10)
        self.assertAlmostEqual(mod04.spearman_corr(a, a), 1.0, places=5)
        self.assertAlmostEqual(mod04.ssim_2d(a, a), 1.0, places=5)

        img = Image.new("RGB", (64, 64), color=(100, 120, 140))
        rng = np.random.default_rng(42)
        for _name, (levels, fn) in mod04.PERTURBATIONS.items():
            out_img = fn(img, levels[0], rng)
            self.assertEqual(out_img.size, (64, 64))

        occ = mod04.occlude_image_by_heatmap(img, np.ones((224, 224)), top_ratio=0.20, random_mask=False, rng=rng)
        self.assertEqual(occ.size, (224, 224))

    def test_rag_benchmark_script_05(self):
        mod05 = _load_script_module("05_rag_search.py", "script05")
        df = mod05.evaluate_retrieval(k=5)
        self.assertEqual(list(df["mode"]), ["bm25", "semantic", "hybrid"])
        self.assertTrue((df["mrr"] >= 0.85).all())
        self.assertTrue((df["ndcg@5"] >= 0.70).all())


if __name__ == "__main__":
    unittest.main()
