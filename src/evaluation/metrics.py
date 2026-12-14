"""Multi-class classification metrics in pure NumPy (Section 9.1).

Implementations are explicit so the manuscript can cite the exact formula; the
tests cross-check them against scikit-learn.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Any

import numpy as np

from src.data.split import EUROSAT_CLASSES

IntLabels = np.ndarray | Sequence[int]
FloatLabels = np.ndarray | Sequence[float]


def confusion_matrix(y_true: IntLabels, y_pred: IntLabels, num_classes: int = 10) -> np.ndarray:
    """Rows are ground truth, columns are predictions."""
    truth = np.asarray(y_true).astype(np.int64).reshape(-1)
    pred = np.asarray(y_pred).astype(np.int64).reshape(-1)
    if truth.shape != pred.shape:
        raise ValueError("y_true and y_pred must have the same length")
    if truth.size and (int(np.min(truth)) < 0 or int(np.max(truth)) >= num_classes):
        raise ValueError("y_true labels out of range")
    if pred.size and (int(np.min(pred)) < 0 or int(np.max(pred)) >= num_classes):
        raise ValueError("y_pred labels out of range")
    cm = np.zeros((num_classes, num_classes), dtype=np.int64)
    np.add.at(cm, (truth, pred), 1)
    return cm


def overall_accuracy(cm: np.ndarray) -> float:
    total = cm.sum()
    return float(np.trace(cm) / total) if total else 0.0


def per_class_report(cm: np.ndarray, class_names: Sequence[str] = EUROSAT_CLASSES) -> list[dict[str, Any]]:
    """Precision, recall, F1, IoU and support for every class."""
    rows: list[dict[str, Any]] = []
    for idx, name in enumerate(class_names[: cm.shape[0]]):
        tp = float(cm[idx, idx])
        fp = float(cm[:, idx].sum() - tp)
        fn = float(cm[idx, :].sum() - tp)
        precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = 2 * precision * recall / (precision + recall) if (precision + recall) > 0 else 0.0
        union = tp + fp + fn
        rows.append(
            {
                "label": idx,
                "class_name": name,
                "precision": precision,
                "recall": recall,
                "f1": f1,
                "iou": tp / union if union > 0 else 0.0,
                "support": float(cm[idx, :].sum()),
            }
        )
    return rows


def macro_f1(cm: np.ndarray) -> float:
    rows = per_class_report(cm)
    return float(np.mean([row["f1"] for row in rows]))


def micro_f1(cm: np.ndarray) -> float:
    tp = float(np.trace(cm))
    total = float(cm.sum())
    if total == 0 or tp == 0:
        return 0.0
    precision = tp / total
    recall = tp / total
    return 2 * precision * recall / (precision + recall)


def cohen_kappa(cm: np.ndarray) -> float:
    """``kappa = (p_o - p_e) / (1 - p_e)`` with ``p_e`` from the margins."""
    total = cm.sum()
    if total == 0:
        return 0.0
    p_o = np.trace(cm) / total
    row = cm.sum(axis=1) / total
    col = cm.sum(axis=0) / total
    p_e = float(np.dot(row, col))
    if np.isclose(1.0 - p_e, 0.0):
        return 0.0
    return float((p_o - p_e) / (1 - p_e))


def classification_metrics(
    y_true: IntLabels,
    y_pred: IntLabels,
    num_classes: int = 10,
    class_names: Sequence[str] = EUROSAT_CLASSES,
) -> dict[str, Any]:
    """Full metric bundle for a JSON report."""
    cm = confusion_matrix(y_true, y_pred, num_classes)
    rows = per_class_report(cm, class_names)
    return {
        "overall_accuracy": overall_accuracy(cm),
        "macro_f1": macro_f1(cm),
        "micro_f1": micro_f1(cm),
        "kappa": cohen_kappa(cm),
        "n_samples": int(cm.sum()),
        "per_class": rows,
        "confusion_matrix": cm.tolist(),
    }


def normalized_confusion_matrix(cm: np.ndarray) -> np.ndarray:
    """Row-normalized confusion matrix (recall per class)."""
    with np.errstate(invalid="ignore", divide="ignore"):
        norm = cm.astype(np.float64) / cm.sum(axis=1, keepdims=True)
    return np.nan_to_num(norm, nan=0.0)


def roc_auc_score_safe(y_true: IntLabels, y_score: FloatLabels) -> float:
    """Binary ROC-AUC that returns 0.5 when only one class is present."""
    truth = np.asarray(y_true).astype(int).reshape(-1)
    scores = np.asarray(y_score, dtype=np.float64).reshape(-1)
    if truth.size == 0 or np.unique(truth).size < 2:
        return 0.5
    from sklearn.metrics import roc_auc_score

    return float(roc_auc_score(truth, scores))


def driver_attribution(
    class_names: Sequence[str],
    counts: Sequence[int],
) -> dict[str, float]:
    """Share of confirmed conversions by land-cover driver, in percent."""
    values = np.asarray(counts, dtype=np.float64)
    total = values.sum()
    if total <= 0:
        return {name: 0.0 for name in class_names}
    return {name: float(100.0 * count / total) for name, count in zip(class_names, values, strict=False)}
