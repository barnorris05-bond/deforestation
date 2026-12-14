"""Export calibrated EuroSATResNet50 (T=0.5794) to ONNX and verify ORT parity.

Usage:
    python scripts/export_onnx.py
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
import torch  # noqa: E402
import torch.nn as nn  # noqa: E402
from PIL import Image  # noqa: E402

from src.data.transforms import get_transforms  # noqa: E402
from src.models.resnet50 import EuroSATResNet50, load_checkpoint  # noqa: E402


class CalibratedEuroSATResNet50(nn.Module):
    """Wraps EuroSATResNet50 with post-hoc temperature scaling before softmax."""

    def __init__(self, base_model: EuroSATResNet50, temperature: float) -> None:
        super().__init__()
        if temperature <= 0:
            raise ValueError(f"Temperature must be positive, got {temperature}")
        self.base_model = base_model
        self.register_buffer(
            "temperature",
            torch.tensor(float(temperature), dtype=torch.float32),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        logits = self.base_model(x)
        return torch.softmax(logits / self.temperature, dim=1)


def load_calibration_temperature(calibration_path: Path) -> float:
    payload = json.loads(calibration_path.read_text(encoding="utf-8"))
    return float(payload["temperature"])


def load_test_batch(splits_csv: Path, count: int = 32, image_size: int = 128) -> torch.Tensor:
    df = pd.read_csv(splits_csv)
    transform = get_transforms(image_size=image_size, is_train=False)
    tensors: list[torch.Tensor] = []
    for raw_path in df["filepath"].head(count):
        path = Path(raw_path)
        if not path.exists():
            # Allow relative paths when running from another mount
            candidate = ROOT / "data/raw/EuroSAT_RGB" / path.parent.name / path.name
            path = candidate if candidate.exists() else path
        with Image.open(path) as img:
            rgb = img.convert("RGB")
            tensors.append(transform(rgb))
    if len(tensors) < count:
        raise RuntimeError(f"Expected {count} test images, found {len(tensors)}")
    return torch.stack(tensors, dim=0)


def export_and_verify(
    checkpoint_path: Path,
    calibration_path: Path,
    output_path: Path,
    backend_copy_path: Path | None,
    splits_csv: Path,
    image_size: int = 128,
    n_parity_samples: int = 32,
    max_diff_tol: float = 1e-5,
) -> dict[str, object]:
    import onnx
    import onnxruntime as ort

    temperature = load_calibration_temperature(calibration_path)
    base_model = load_checkpoint(str(checkpoint_path), device="cpu", pretrained=False)
    base_model.eval()

    wrapped = CalibratedEuroSATResNet50(base_model, temperature=temperature)
    wrapped.eval()

    output_path.parent.mkdir(parents=True, exist_ok=True)
    dummy_input = torch.randn(1, 3, image_size, image_size, dtype=torch.float32)

    export_kwargs: dict[str, object] = {
        "export_params": True,
        "opset_version": 17,
        "do_constant_folding": True,
        "input_names": ["input"],
        "output_names": ["probs"],
        "dynamic_axes": {
            "input": {0: "batch_size"},
            "probs": {0: "batch_size"},
        },
    }
    # Use classic TorchScript exporter for deterministic opset-17 parity.
    try:
        torch.onnx.export(
            wrapped,
            (dummy_input,),
            str(output_path),
            dynamo=False,
            **export_kwargs,  # type: ignore[arg-type]
        )
    except TypeError:
        torch.onnx.export(
            wrapped,
            (dummy_input,),
            str(output_path),
            **export_kwargs,  # type: ignore[arg-type]
        )

    onnx_model = onnx.load(str(output_path))
    onnx.checker.check_model(onnx_model)

    batch = load_test_batch(splits_csv, count=n_parity_samples, image_size=image_size)
    with torch.no_grad():
        torch_probs = wrapped(batch).cpu().numpy()

    session = ort.InferenceSession(
        str(output_path),
        providers=["CPUExecutionProvider"],
    )
    ort_probs = session.run(["probs"], {"input": batch.numpy()})[0]

    abs_diff = np.abs(torch_probs - ort_probs)
    max_abs_diff = float(abs_diff.max())
    mean_abs_diff = float(abs_diff.mean())
    top1_torch = torch_probs.argmax(axis=1)
    top1_ort = ort_probs.argmax(axis=1)
    top1_agreement = float((top1_torch == top1_ort).mean())
    prob_sum_error = float(np.abs(ort_probs.sum(axis=1) - 1.0).max())

    if top1_agreement < 1.0:
        raise AssertionError(
            f"Top-1 parity mismatch between PyTorch and ONNX Runtime: {top1_agreement:.4f}"
        )
    if max_abs_diff >= max_diff_tol:
        raise AssertionError(
            f"Max abs diff {max_abs_diff:.3e} exceeded tolerance {max_diff_tol:.3e}"
        )

    copied_to: str | None = None
    if backend_copy_path is not None:
        backend_copy_path.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(output_path, backend_copy_path)
        copied_to = str(backend_copy_path)

    report = {
        "onnx_path": str(output_path),
        "backend_copy_path": copied_to,
        "size_mb": round(output_path.stat().st_size / (1024 * 1024), 2),
        "temperature": temperature,
        "image_size": image_size,
        "n_parity_samples": n_parity_samples,
        "top1_agreement": top1_agreement,
        "max_abs_diff": max_abs_diff,
        "mean_abs_diff": mean_abs_diff,
        "max_prob_sum_error": prob_sum_error,
    }
    print(json.dumps(report, indent=2))
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description="Export calibrated ResNet50 to ONNX")
    parser.add_argument(
        "--checkpoint",
        type=Path,
        default=ROOT / "outputs/real_eurosat/checkpoints/best_resnet50_eurosat.pt",
    )
    parser.add_argument(
        "--calibration",
        type=Path,
        default=ROOT / "outputs/real_eurosat/calibration.json",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=ROOT / "showcase/public/models/resnet50_eurosat_calibrated.onnx",
    )
    parser.add_argument(
        "--backend-copy",
        type=Path,
        default=ROOT / "backend/artifacts/resnet50_eurosat_calibrated.onnx",
    )
    parser.add_argument(
        "--splits",
        type=Path,
        default=ROOT / "data/splits/test.csv",
    )
    parser.add_argument("--image-size", type=int, default=128)
    parser.add_argument("--samples", type=int, default=32)
    args = parser.parse_args()

    export_and_verify(
        checkpoint_path=args.checkpoint,
        calibration_path=args.calibration,
        output_path=args.output,
        backend_copy_path=args.backend_copy,
        splits_csv=args.splits,
        image_size=args.image_size,
        n_parity_samples=args.samples,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
