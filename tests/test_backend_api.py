"""End-to-end integration tests for the FastAPI backend and calibrated ONNX bridge."""

from __future__ import annotations

import io
import json
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from backend.config import runtime
from backend.main import app
from fastapi.testclient import TestClient
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
TEST_SPLITS = ROOT / "data/splits/test.csv"
ONNX_PATH = ROOT / "showcase/public/models/resnet50_eurosat_calibrated.onnx"
BACKEND_ONNX_PATH = ROOT / "backend/artifacts/resnet50_eurosat_calibrated.onnx"


@pytest.fixture(scope="module")
def client() -> TestClient:
    return TestClient(app)


def _find_sample_image_bytes(class_name: str) -> bytes | None:
    if not TEST_SPLITS.exists():
        return None
    df = pd.read_csv(TEST_SPLITS)
    subset = df[df["class_name"] == class_name]
    if subset.empty:
        return None
    for raw_path in subset["filepath"].head(10):
        path = Path(str(raw_path))
        if not path.exists():
            candidate = ROOT / "data/raw/EuroSAT_RGB" / class_name / path.name
            path = candidate
        if path.exists():
            return path.read_bytes()
    return None


def _make_dummy_png_bytes(color: tuple[int, int, int] = (24, 96, 36)) -> bytes:
    arr = np.zeros((64, 64, 3), dtype=np.uint8)
    arr[:, :] = color
    buf = io.BytesIO()
    Image.fromarray(arr, mode="RGB").save(buf, format="PNG")
    return buf.getvalue()


def test_health_endpoint(client: TestClient) -> None:
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert abs(body["calibration_temperature"] - 0.5794) < 1e-3
    assert body["artifacts_ready"] is True
    assert "X-RateLimit-Limit" in res.headers


def test_metrics_endpoint(client: TestClient) -> None:
    res = client.get("/api/v1/metrics")
    assert res.status_code == 200
    body = res.json()
    assert abs(body["accuracy"] - 0.9752) < 1e-3
    assert abs(body["macro_f1"] - 0.9743) < 1e-3
    assert abs(body["cohen_kappa"] - 0.9724) < 1e-3
    assert abs(body["ece_before"] - 0.0961) < 1e-3
    assert abs(body["ece_after"] - 0.0055) < 1e-3
    assert abs(body["temperature"] - 0.5794) < 1e-3
    assert len(body["per_class"]) == 10
    assert len(body["confusion_matrix"]) == 10


def test_gap_analysis_endpoint_and_quadrant_filter(client: TestClient) -> None:
    res = client.get("/api/v1/gap-analysis")
    assert res.status_code == 200
    body = res.json()
    assert body["quadrant_filter"] is None
    assert set(body["quadrant_counts"].keys()) == {"Q1", "Q2", "Q3", "Q4"}
    assert len(body["transition_matrix_counts"]) == 10
    assert body["geojson"]["type"] == "FeatureCollection"
    assert len(body["geojson"]["features"]) == body["n_tiles"]

    # Filter by Q1
    res_q1 = client.get("/api/v1/gap-analysis?quadrant=Q1")
    assert res_q1.status_code == 200
    q1_body = res_q1.json()
    assert q1_body["quadrant_filter"] == "Q1"
    for feat in q1_body["geojson"]["features"]:
        assert feat["properties"]["gap_quadrant"] == "Q1"

    # Filter by Q2 (known 3 tiles in real_eurosat eval)
    res_q2 = client.get("/api/v1/gap-analysis?quadrant=Q2")
    assert res_q2.status_code == 200
    q2_body = res_q2.json()
    assert len(q2_body["geojson"]["features"]) == q2_body["quadrant_counts"]["Q2"]

    # Invalid quadrant rejected
    res_bad = client.get("/api/v1/gap-analysis?quadrant=Q9")
    assert res_bad.status_code == 422


def test_predict_patch_valid_and_onnx_parity(client: TestClient) -> None:
    forest_bytes = _find_sample_image_bytes("Forest") or _make_dummy_png_bytes((15, 75, 25))
    res = client.post(
        "/api/v1/predict/patch",
        files={"file": ("forest_sample.jpg", forest_bytes, "image/jpeg")},
    )
    assert res.status_code == 200
    body = res.json()
    probs_sum = sum(body["probabilities"].values())
    assert abs(probs_sum - 1.0) < 1e-4
    assert len(body["top3"]) == 3
    assert 0.0 <= body["forest_probability"] <= 1.0
    assert abs(body["temperature"] - 0.5794) < 1e-3

    # Verify parity with direct PyTorch calibrated output if checkpoint is present
    torch_model = runtime.get_torch_model()
    if torch_model is not None and ONNX_PATH.exists():
        import torch

        tensor, _ = runtime.preprocess_image_bytes(forest_bytes, "forest_sample.jpg")
        with torch.no_grad():
            logits = torch_model(torch.from_numpy(tensor))
            torch_probs = torch.softmax(logits / runtime.temperature, dim=1)[0].numpy()
        api_probs = np.array([body["probabilities"][c] for c in runtime.load_artifact_json("metrics_summary.json")["classes"]])
        assert np.max(np.abs(torch_probs - api_probs)) < 1e-5


def test_predict_patch_invalid_file_returns_400(client: TestClient) -> None:
    res = client.post(
        "/api/v1/predict/patch",
        files={"file": ("not_an_image.txt", b"hello world", "text/plain")},
    )
    assert res.status_code == 400

    res_corrupt = client.post(
        "/api/v1/predict/patch",
        files={"file": ("corrupt.png", b"not-valid-png-bytes", "image/png")},
    )
    assert res_corrupt.status_code == 400


def test_predict_bitemporal_forest_to_annualcrop_detects_deforestation(
    client: TestClient,
) -> None:
    forest_bytes = _find_sample_image_bytes("Forest")
    crop_bytes = _find_sample_image_bytes("AnnualCrop")

    if forest_bytes is None or crop_bytes is None:
        pytest.skip("Real EuroSAT images not available on disk for bitemporal transition test")

    # Pick confident Forest and AnnualCrop images from test split
    df = pd.read_csv(TEST_SPLITS)
    forest_candidates = df[df["class_name"] == "Forest"]["filepath"].head(8)
    crop_candidates = df[df["class_name"] == "AnnualCrop"]["filepath"].head(8)

    chosen_forest = forest_bytes
    for p in forest_candidates:
        path = Path(str(p))
        if path.exists():
            r = client.post(
                "/api/v1/predict/patch",
                files={"file": (path.name, path.read_bytes(), "image/jpeg")},
            )
            if r.json()["predicted_class"] == "Forest" and r.json()["calibrated_confidence"] >= 0.70:
                chosen_forest = path.read_bytes()
                break

    chosen_crop = crop_bytes
    for p in crop_candidates:
        path = Path(str(p))
        if path.exists():
            r = client.post(
                "/api/v1/predict/patch",
                files={"file": (path.name, path.read_bytes(), "image/jpeg")},
            )
            if r.json()["predicted_class"] == "AnnualCrop" and r.json()["calibrated_confidence"] >= 0.70:
                chosen_crop = path.read_bytes()
                break

    res = client.post(
        "/api/v1/predict/bitemporal",
        files={
            "t1_file": ("t1_forest.jpg", chosen_forest, "image/jpeg"),
            "t2_file": ("t2_crop.jpg", chosen_crop, "image/jpeg"),
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["class_t1"] == "Forest"
    assert body["class_t2"] == "AnnualCrop"
    assert body["deforestation_detected"] is True
    assert body["change_category"] == "anthropogenic_deforestation"
    assert body["deforestation_change_score"] > 0.5
    assert body["forest_prob_delta"] < 0.0


def test_gradcam_artifact_bundle_valid() -> None:
    gradcam_path = ROOT / "showcase/public/data/api/gradcam_samples.json"
    assert gradcam_path.exists()
    payload = json.loads(gradcam_path.read_text(encoding="utf-8"))
    assert len(payload["samples"]) == 5
    for sample in payload["samples"]:
        assert sample["original_png_b64"].startswith("data:image/png;base64,")
        assert sample["gradcam_overlay_b64"].startswith("data:image/png;base64,")


def test_onnx_copied_to_backend_artifacts() -> None:
    assert ONNX_PATH.exists()
    assert BACKEND_ONNX_PATH.exists()
    assert ONNX_PATH.stat().st_size == BACKEND_ONNX_PATH.stat().st_size


def test_gee_status_endpoint(client: TestClient) -> None:
    res = client.get("/api/v1/gee/status")
    assert res.status_code == 200
    body = res.json()
    assert body["aoi"]["crs"] == "EPSG:32720"
    assert len(body["tasks"]) == 3


def test_predict_patch_with_live_gradcam(client: TestClient) -> None:
    forest_bytes = _find_sample_image_bytes("Forest") or _make_dummy_png_bytes((15, 75, 25))
    res = client.post(
        "/api/v1/predict/patch?include_gradcam=true",
        files={"file": ("forest_sample.jpg", forest_bytes, "image/jpeg")},
    )
    assert res.status_code == 200
    body = res.json()
    if runtime.get_torch_model() is not None:
        assert body["gradcam_overlay_b64"] is not None
        assert body["gradcam_overlay_b64"].startswith("data:image/png;base64,")
