"""Locked-model evaluation: metrics, calibration, Grad-CAM and report artifacts."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np
import torch

from src.config import Config, load_config, output_dir
from src.data.dataset import build_dataloaders
from src.evaluation.calibration import calibration_report
from src.evaluation.metrics import classification_metrics, normalized_confusion_matrix
from src.evaluation.report import save_confusion_figure, save_gradcam_grid, save_tables
from src.models.gradcam import GradCAM
from src.models.resnet50 import load_checkpoint
from src.training.engine import resolve_device
from src.utils.logging import get_logger

log = get_logger("evaluate")


@torch.no_grad()
def collect_predictions(model, loader, device: torch.device) -> dict[str, np.ndarray]:
    """Run the model once and return logits, targets and file-level predictions."""
    model.eval()
    logits_all, targets_all = [], []
    for images, targets in loader:
        images = images.to(device)
        logits_all.append(model(images).float().cpu().numpy())
        targets_all.append(np.asarray(targets))
    return {"logits": np.concatenate(logits_all), "targets": np.concatenate(targets_all)}


def run_evaluation(
    cfg: Config | None = None,
    checkpoint: str | Path | None = None,
    split: str = "test",
    device: str | None = None,
    make_figures: bool = True,
) -> dict[str, Any]:
    """Evaluate a checkpoint on a split and write JSON/CSV/LaTeX artifacts."""
    cfg = cfg or load_config()
    torch_device = resolve_device(device)
    ckpt_path = Path(checkpoint) if checkpoint else cfg.resolve("training.checkpoint_dir") / "best_resnet50_eurosat.pt"
    if not ckpt_path.exists():
        raise FileNotFoundError(f"Checkpoint not found: {ckpt_path}")

    model = load_checkpoint(str(ckpt_path), device=torch_device).to(torch_device)
    loaders = build_dataloaders(
        splits_dir=cfg.resolve("data.splits_dir"),
        image_size=cfg.data.image_size,
        batch_size=cfg.evaluation.batch_size,
        num_workers=0,
        with_test=True,
    )
    if split not in loaders:
        raise KeyError(f"Split '{split}' not available")
    loader = loaders[split]

    outputs = collect_predictions(model, loader, torch_device)
    logits, targets = outputs["logits"], outputs["targets"]
    preds = logits.argmax(axis=1)

    metrics = classification_metrics(targets, preds)
    calib = calibration_report(
        logits, targets, n_bins=cfg.evaluation.num_bins, ece_threshold=cfg.evaluation.ece_threshold
    )

    tables_dir = cfg.resolve("evaluation.tables_dir")
    figures_dir = cfg.resolve("evaluation.figures_dir")
    tables_dir.mkdir(parents=True, exist_ok=True)
    artifacts = save_tables(metrics, calib, tables_dir, split=split)

    report: dict[str, Any] = {
        "split": split,
        "checkpoint": str(ckpt_path),
        "metrics": metrics,
        "calibration": calib,
        "normalized_confusion_matrix": normalized_confusion_matrix(
            np.asarray(metrics["confusion_matrix"])
        ).tolist(),
        "artifacts": artifacts,
    }

    # Canonical calibration file consumed by the geospatial inference stage.
    calibration_path = output_dir(cfg) / "calibration.json"
    calibration_path.write_text(json.dumps(calib, indent=2), encoding="utf-8")
    report["artifacts"]["calibration"] = str(calibration_path)

    if make_figures:
        figures_dir.mkdir(parents=True, exist_ok=True)
        report["artifacts"]["confusion_figure"] = str(
            save_confusion_figure(metrics, figures_dir / f"confusion_matrix_{split}.png")
        )
        gradcam_path = save_gradcam_grid(
            model, loader.dataset, torch_device, figures_dir / f"gradcam_grid_{split}.png"
        )
        if gradcam_path:
            report["artifacts"]["gradcam_grid"] = str(gradcam_path)

    (tables_dir / f"evaluation_{split}.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    log.info("Overall accuracy %.4f | macro-F1 %.4f | kappa %.4f",
             metrics["overall_accuracy"], metrics["macro_f1"], metrics["kappa"])
    log.info("ECE before %.4f -> after %.4f (T=%.3f)",
             calib["ece_before"], calib["ece_after"], calib["temperature"])
    return report


class _GradCAMHolder:
    """Lazily created Grad-CAM helper so hooks are registered once."""

    def __init__(self, model, device):
        self.model = model.to(device)
        self.device = device
        self.cam = GradCAM(model)

    def heatmap_for(self, image_tensor: torch.Tensor, target: int) -> np.ndarray:
        tensor = image_tensor.unsqueeze(0).to(self.device)
        return self.cam.generate_heatmap(tensor, target).numpy()


def top_confusion_pairs(cm: np.ndarray, class_names, top_k: int = 5) -> list[dict]:
    """Most frequent off-diagonal confusions, for the error-analysis section."""
    cm = np.asarray(cm)
    pairs = []
    for i in range(cm.shape[0]):
        for j in range(cm.shape[1]):
            if i != j and cm[i, j] > 0:
                pairs.append(
                    {"true": class_names[i], "predicted": class_names[j], "count": int(cm[i, j])}
                )
    return sorted(pairs, key=lambda p: p["count"], reverse=True)[:top_k]
