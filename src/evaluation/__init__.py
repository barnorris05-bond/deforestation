"""Metrics, calibration (ECE / temperature scaling), reports and Grad-CAM grids."""

from src.evaluation.calibration import (
    apply_temperature,
    expected_calibration_error,
    fit_temperature,
    reliability_diagram_data,
)
from src.evaluation.metrics import (
    classification_metrics,
    cohen_kappa,
    confusion_matrix,
    per_class_report,
)

__all__ = [
    "confusion_matrix",
    "per_class_report",
    "cohen_kappa",
    "classification_metrics",
    "expected_calibration_error",
    "reliability_diagram_data",
    "fit_temperature",
    "apply_temperature",
]
