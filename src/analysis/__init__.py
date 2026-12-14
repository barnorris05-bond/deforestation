"""Benchmark alignment, four-quadrant gap taxonomy and statistical testing."""

from src.analysis.gap_taxonomy import (
    QUADRANT_DESCRIPTIONS,
    agreement_metrics,
    classify_quadrants,
    gap_summary,
    quadrant_counts,
)
from src.analysis.statistics import bootstrap_ci, mcnemar_test, morans_i

__all__ = [
    "classify_quadrants",
    "quadrant_counts",
    "agreement_metrics",
    "gap_summary",
    "QUADRANT_DESCRIPTIONS",
    "mcnemar_test",
    "bootstrap_ci",
    "morans_i",
]
