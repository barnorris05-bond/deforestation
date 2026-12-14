"""Tables and publication figures (300 DPI) for the manuscript."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

from src.data.split import EUROSAT_CLASSES


def per_class_table(metrics: dict[str, object]) -> pd.DataFrame:
    df = pd.DataFrame(metrics["per_class"])
    return df[["label", "class_name", "precision", "recall", "f1", "iou", "support"]]


def to_latex_table(df: pd.DataFrame, caption: str, label: str, float_format: str = "%.4f") -> str:
    body = df.to_latex(index=False, float_format=float_format, escape=True)
    return (
        "\\begin{table}[htbp]\n\\centering\n"
        f"\\caption{{{caption}}}\n\\label{{{label}}}\n"
        "\\resizebox{\\linewidth}{!}{%\n" + body + "}\n\\end{table}\n"
    )


def save_tables(metrics: dict[str, object], calibration: dict[str, object], out_dir: str | Path,
                split: str = "test") -> dict[str, str]:
    """Write per-class metrics and the calibration summary as CSV + LaTeX."""
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    table = per_class_table(metrics)
    csv_path = out / f"table1_per_class_{split}.csv"
    table.to_csv(csv_path, index=False, float_format="%.6f")

    table["class_name"] = table["class_name"].str.replace("_", "\\_", regex=False)
    tex_path = out / f"table1_per_class_{split}.tex"
    summary = (
        f"Overall accuracy {metrics['overall_accuracy']:.4f}, macro-F1 {metrics['macro_f1']:.4f}, "
        f"Cohen kappa {metrics['kappa']:.4f}; ECE {calibration['ece_before']:.4f} -> "
        f"{calibration['ece_after']:.4f} at T={calibration['temperature']:.3f}."
    )
    tex_path.write_text(
        to_latex_table(table, summary, f"tab:per_class_{split}"), encoding="utf-8"
    )

    calib_path = out / f"calibration_{split}.json"
    import json

    calib_path.write_text(json.dumps(calibration, indent=2), encoding="utf-8")
    return {"per_class_csv": str(csv_path), "per_class_tex": str(tex_path), "calibration_json": str(calib_path)}


def save_confusion_figure(metrics: dict[str, object], path: str | Path, dpi: int = 300) -> Path:
    """Normalized confusion matrix heat map."""
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    cm = np.asarray(metrics["confusion_matrix"], dtype=np.float64)
    norm = np.divide(cm, cm.sum(axis=1, keepdims=True), out=np.zeros_like(cm), where=cm.sum(axis=1, keepdims=True) > 0)

    out = Path(path)
    out.parent.mkdir(parents=True, exist_ok=True)
    fig, ax = plt.subplots(figsize=(7.5, 6.5))
    im = ax.imshow(norm, cmap="Blues", vmin=0.0, vmax=1.0)
    ax.set_xticks(range(len(EUROSAT_CLASSES)), EUROSAT_CLASSES, rotation=45, ha="right", fontsize=8)
    ax.set_yticks(range(len(EUROSAT_CLASSES)), EUROSAT_CLASSES, fontsize=8)
    ax.set_xlabel("Predicted class")
    ax.set_ylabel("True class")
    for i in range(norm.shape[0]):
        for j in range(norm.shape[1]):
            if norm[i, j] > 0.005:
                ax.text(j, i, f"{norm[i, j]:.2f}", ha="center", va="center", fontsize=6,
                        color="white" if norm[i, j] > 0.5 else "black")
    fig.colorbar(im, ax=ax, fraction=0.046, pad=0.04, label="Row-normalized fraction")
    fig.tight_layout()
    fig.savefig(out, dpi=dpi)
    plt.close(fig)
    return out


def save_training_curves(history: list[dict], path: str | Path, dpi: int = 300) -> Path | None:
    """Two-panel loss/accuracy curve with the phase boundary marked."""
    if not history:
        return None
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    epochs = [rec["epoch"] for rec in history]
    out = Path(path)
    out.parent.mkdir(parents=True, exist_ok=True)
    fig, axes = plt.subplots(1, 2, figsize=(11, 4))
    axes[0].plot(epochs, [r["train_loss"] for r in history], label="train")
    axes[0].plot(epochs, [r["val_loss"] for r in history], label="val")
    axes[0].set_ylabel("Loss")
    axes[1].plot(epochs, [r["train_accuracy"] for r in history], label="train")
    axes[1].plot(epochs, [r["val_accuracy"] for r in history], label="val")
    axes[1].set_ylabel("Accuracy")
    for ax in axes:
        boundary = max(r["epoch"] for r in history if r["phase"] == 1)
        ax.axvline(boundary + 0.5, linestyle="--", color="grey", label="phase 1 -> 2")
        ax.set_xlabel("Epoch")
        ax.legend(fontsize=8)
    fig.tight_layout()
    fig.savefig(out, dpi=dpi)
    plt.close(fig)
    return out


def save_gradcam_grid(model, dataset, device, path: str | Path, samples_per_class: int = 1,
                      classes=(1, 0, 3, 5), dpi: int = 300) -> Path | None:
    """RGB / heatmap / overlay grid for Forest, AnnualCrop, Highway, Pasture."""
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import torch

    from src.data.transforms import unnormalize
    from src.models.gradcam import GradCAM, overlay_heatmap

    df = dataset.df
    selected = []
    for label in classes:
        subset = df[df["label"] == label].head(samples_per_class)
        selected.extend(subset.index.tolist())
    if not selected:
        return None

    model.eval()
    cam = GradCAM(model)
    out = Path(path)
    out.parent.mkdir(parents=True, exist_ok=True)
    fig, axes = plt.subplots(len(selected), 3, figsize=(6, 2 * len(selected)), squeeze=False)
    try:
        for row, idx in enumerate(selected):
            image, label = dataset[int(idx)]
            tensor = image.unsqueeze(0).to(device)
            # Prediction under no_grad, attribution outside it (Grad-CAM needs gradients).
            with torch.no_grad():
                pred = int(model(tensor).argmax(dim=1).item())
            heatmap = cam.generate_heatmap(tensor, pred).numpy()
            rgb = unnormalize(image.numpy()).transpose(1, 2, 0)
            panels = [
                (rgb, f"true {EUROSAT_CLASSES[label]}\npred {EUROSAT_CLASSES[pred]}", None),
                (heatmap, "Grad-CAM", "jet"),
                (overlay_heatmap(rgb, heatmap), "overlay", None),
            ]
            for col, (img, title, cmap) in enumerate(panels):
                ax = axes[row, col]
                ax.imshow(img, cmap=cmap) if cmap else ax.imshow(img)
                ax.set_title(title, fontsize=7)
                ax.axis("off")
    finally:
        cam.remove_hooks()
    fig.tight_layout()
    fig.savefig(out, dpi=dpi)
    plt.close(fig)
    return out
