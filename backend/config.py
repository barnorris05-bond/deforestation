"""Runtime configuration, artifact loading, and ONNX/PyTorch inference bridge."""

from __future__ import annotations

import base64
import io
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, UnidentifiedImageError

from src.data.split import EUROSAT_CLASSES, FOREST_IDX
from src.data.transforms import IMAGENET_MEAN, IMAGENET_STD
from src.geospatial.radiometry import percentile_stretch
from src.geospatial.transitions import ANTHROPOGENIC_INDICES

ROOT = Path(__file__).resolve().parent.parent

DEFAULT_ARTIFACTS_DIR = ROOT / "backend/artifacts"
FALLBACK_ARTIFACTS_DIR = ROOT / "showcase/public/data/api"
DEFAULT_ONNX_PATH = ROOT / "backend/artifacts/resnet50_eurosat_calibrated.onnx"
FALLBACK_ONNX_PATH = ROOT / "showcase/public/models/resnet50_eurosat_calibrated.onnx"
DEFAULT_CKPT_PATH = ROOT / "outputs/real_eurosat/checkpoints/best_resnet50_eurosat.pt"
DEFAULT_CALIB_PATH = ROOT / "outputs/real_eurosat/calibration.json"

ALLOWED_IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".tif", ".tiff"}
ALLOWED_CONTENT_TYPES = {
    "image/png",
    "image/jpeg",
    "image/jpg",
    "image/tiff",
    "image/x-tiff",
    "application/octet-stream",
}


class Settings:
    """Environment-driven backend settings."""

    def __init__(self) -> None:
        self.artifacts_dir = Path(os.getenv("ARTIFACTS_DIR", str(DEFAULT_ARTIFACTS_DIR)))
        self.fallback_artifacts_dir = Path(
            os.getenv("FALLBACK_ARTIFACTS_DIR", str(FALLBACK_ARTIFACTS_DIR))
        )
        self.onnx_model_path = Path(os.getenv("ONNX_MODEL_PATH", str(DEFAULT_ONNX_PATH)))
        self.pytorch_checkpoint_path = Path(
            os.getenv("PYTORCH_CHECKPOINT_PATH", str(DEFAULT_CKPT_PATH))
        )
        self.calibration_path = Path(
            os.getenv("CALIBRATION_PATH", str(DEFAULT_CALIB_PATH))
        )
        self.gee_project_id = os.getenv("GEE_PROJECT_ID", "").strip()
        self.image_size = int(os.getenv("MODEL_IMAGE_SIZE", "128"))

        raw_origins = os.getenv(
            "ALLOWED_ORIGINS",
            "http://localhost:3000,http://127.0.0.1:3000",
        )
        self.allowed_origins = [o.strip() for o in raw_origins.split(",") if o.strip()]
        self.allowed_origin_regex = os.getenv(
            "ALLOWED_ORIGIN_REGEX",
            r"^https://.*\.vercel\.app$",
        )


settings = Settings()


class ModelRuntime:
    """Thread-safe holder for ONNX Runtime session, optional PyTorch model, and cached artifacts."""

    def __init__(self) -> None:
        self._ort_session: Any | None = None
        self._torch_model: Any | None = None
        self._temperature: float | None = None

    @property
    def temperature(self) -> float:
        if self._temperature is None:
            if settings.calibration_path.exists():
                payload = json.loads(settings.calibration_path.read_text(encoding="utf-8"))
                self._temperature = float(payload["temperature"])
            else:
                self._temperature = 0.5794
        return self._temperature

    def get_ort_session(self) -> Any | None:
        if self._ort_session is not None:
            return self._ort_session
        model_path = (
            settings.onnx_model_path
            if settings.onnx_model_path.exists()
            else FALLBACK_ONNX_PATH
        )
        if not model_path.exists():
            return None
        try:
            import onnxruntime as ort

            self._ort_session = ort.InferenceSession(
                str(model_path),
                providers=["CPUExecutionProvider"],
            )
            return self._ort_session
        except Exception:
            return None

    def get_torch_model(self) -> Any | None:
        if self._torch_model is not None:
            return self._torch_model
        if not settings.pytorch_checkpoint_path.exists():
            return None
        try:
            from src.models.resnet50 import load_checkpoint

            model = load_checkpoint(
                str(settings.pytorch_checkpoint_path),
                device="cpu",
                pretrained=False,
            )
            model.eval()
            self._torch_model = model
            return self._torch_model
        except Exception:
            return None

    def resolve_artifact(self, filename: str) -> Path:
        primary = settings.artifacts_dir / filename
        if primary.exists():
            return primary
        fallback = settings.fallback_artifacts_dir / filename
        if fallback.exists():
            return fallback
        raise FileNotFoundError(f"Artifact not found: {filename}")

    def load_artifact_json(self, filename: str) -> dict[str, Any]:
        path = self.resolve_artifact(filename)
        return json.loads(path.read_text(encoding="utf-8"))

    def artifact_timestamps(self) -> dict[str, str | None]:
        names = [
            "metrics_summary.json",
            "gap_analysis_summary.json",
            "quadrants_sample.geojson",
            "gradcam_samples.json",
        ]
        out: dict[str, str | None] = {}
        for name in names:
            try:
                p = self.resolve_artifact(name)
                ts = datetime.fromtimestamp(p.stat().st_mtime, tz=timezone.utc).isoformat()
                out[name] = ts
            except FileNotFoundError:
                out[name] = None
        return out

    def preprocess_image_bytes(
        self, raw_bytes: bytes, filename: str | None = None
    ) -> tuple[np.ndarray, np.ndarray]:
        """Decode PNG/JPG/TIFF bytes into ((1,3,S,S) float32 tensor, (S,S,3) float32 [0,1] RGB)."""
        ext = Path(filename or "").suffix.lower()
        if ext and ext not in ALLOWED_IMAGE_EXTENSIONS:
            raise ValueError(f"Unsupported image extension: {ext}")

        rgb_uint8: np.ndarray | None = None
        # Try Pillow first for PNG/JPG and standard 8-bit TIFF
        try:
            with Image.open(io.BytesIO(raw_bytes)) as img:
                if img.mode in ("I;16", "I", "F"):
                    arr = np.asarray(img, dtype=np.float32)
                    if arr.ndim == 2:
                        arr = np.stack([arr, arr, arr], axis=-1)
                    rgb_uint8 = percentile_stretch(arr[:, :, :3])
                else:
                    rgb_uint8 = np.asarray(img.convert("RGB"), dtype=np.uint8)
        except (UnidentifiedImageError, OSError):
            rgb_uint8 = None

        # Fallback to rasterio MemoryFile for multi-band GeoTIFFs
        if rgb_uint8 is None and ext in {".tif", ".tiff"}:
            try:
                from rasterio.io import MemoryFile

                with MemoryFile(raw_bytes) as memfile, memfile.open() as src:
                    bands = list(range(1, min(3, src.count) + 1))
                    arr = np.transpose(src.read(bands), (1, 2, 0)).astype(np.float32)
                    if arr.shape[2] == 1:
                        arr = np.repeat(arr, 3, axis=2)
                    rgb_uint8 = percentile_stretch(arr)
            except Exception as exc:
                raise ValueError(f"Unable to decode TIFF payload: {exc}") from exc

        if rgb_uint8 is None:
            raise ValueError("Invalid or corrupted image file. Upload PNG, JPEG, or GeoTIFF.")

        size = settings.image_size
        resized = Image.fromarray(rgb_uint8, mode="RGB").resize(
            (size, size), Image.Resampling.BICUBIC
        )
        rgb_float = np.asarray(resized, dtype=np.float32) / 255.0

        mean = np.asarray(IMAGENET_MEAN, dtype=np.float32).reshape(1, 1, 3)
        std = np.asarray(IMAGENET_STD, dtype=np.float32).reshape(1, 1, 3)
        normalized = (rgb_float - mean) / std
        tensor = np.transpose(normalized, (2, 0, 1))[None, ...].astype(np.float32)
        return tensor, rgb_float

    def predict_probabilities(self, input_tensor: np.ndarray) -> tuple[np.ndarray, str]:
        """Run calibrated inference via ONNX Runtime (preferred) or PyTorch fallback."""
        ort_session = self.get_ort_session()
        if ort_session is not None:
            probs = ort_session.run(["probs"], {"input": input_tensor})[0][0]
            probs = np.asarray(probs, dtype=np.float64)
            probs = probs / np.clip(probs.sum(), 1e-12, None)
            return probs, "onnx"

        torch_model = self.get_torch_model()
        if torch_model is not None:
            import torch

            with torch.no_grad():
                logits = torch_model(torch.from_numpy(input_tensor))
                probs_t = torch.softmax(logits / self.temperature, dim=1)[0]
            return probs_t.cpu().numpy().astype(np.float64), "pytorch"

        raise RuntimeError(
            "Neither ONNX model nor PyTorch checkpoint is available for inference."
        )

    def generate_gradcam_overlay(
        self, input_tensor: np.ndarray, rgb_float: np.ndarray, target_class: int
    ) -> str | None:
        torch_model = self.get_torch_model()
        if torch_model is None:
            return None

        import torch

        from src.models.gradcam import GradCAM, overlay_heatmap

        ten = torch.from_numpy(input_tensor).requires_grad_(True)
        with GradCAM(torch_model) as cam:
            heatmap = cam.generate_heatmap(ten, target_class=target_class).numpy()

        overlay_float = overlay_heatmap(rgb_float, heatmap, alpha=0.45)
        overlay_uint8 = np.clip(overlay_float * 255.0, 0, 255).astype(np.uint8)
        buf = io.BytesIO()
        Image.fromarray(overlay_uint8, mode="RGB").save(buf, format="PNG")
        b64 = base64.b64encode(buf.getvalue()).decode("ascii")
        return f"data:image/png;base64,{b64}"

    @staticmethod
    def summarize_probs(probs: np.ndarray) -> dict[str, Any]:
        pred_idx = int(np.argmax(probs))
        order = np.argsort(probs)[::-1]
        top3 = [
            {"class_name": EUROSAT_CLASSES[int(i)], "probability": round(float(probs[i]), 6)}
            for i in order[:3]
        ]
        prob_map = {
            EUROSAT_CLASSES[i]: round(float(probs[i]), 6)
            for i in range(len(EUROSAT_CLASSES))
        }
        forest_prob = float(probs[FOREST_IDX])
        anthro_prob = float(sum(probs[i] for i in ANTHROPOGENIC_INDICES))
        return {
            "pred_idx": pred_idx,
            "predicted_class": EUROSAT_CLASSES[pred_idx],
            "calibrated_confidence": round(float(probs[pred_idx]), 6),
            "forest_probability": round(forest_prob, 6),
            "non_forest_probability": round(max(0.0, 1.0 - forest_prob), 6),
            "anthropogenic_probability": round(anthro_prob, 6),
            "top3": top3,
            "probabilities": prob_map,
        }


runtime = ModelRuntime()
