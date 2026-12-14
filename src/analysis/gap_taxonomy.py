"""Four-quadrant spatial gap taxonomy and agreement metrics (Section 12.3-12.4)."""

from __future__ import annotations

from collections.abc import Sequence
from typing import Any

import numpy as np
import pandas as pd

from src.analysis.statistics import mcnemar_from_arrays, moran_permutation_test, queen_weights
from src.data.split import ANTHROPOGENIC_CLASSES, EUROSAT_CLASSES

QUADRANT_DESCRIPTIONS: dict[str, str] = {
    "Q1": "Confirmed loss: model and GFW both flag conversion (driver attribution adds value).",
    "Q2": "Omission gap: GFW flags loss the model misses (sub-patch or under-canopy clearing).",
    "Q3": "Commission / early-detection gap: model flags loss GFW misses (small-scale or infrastructure).",
    "Q4": "Intact landscape: neither source flags loss.",
}


def classify_quadrants(dl: np.ndarray | Sequence[int], gfw: np.ndarray | Sequence[int]) -> np.ndarray:
    """Map paired binary labels to Q1..Q4 strings."""
    model = np.asarray(dl).astype(int).reshape(-1)
    reference = np.asarray(gfw).astype(int).reshape(-1)
    if model.shape != reference.shape:
        raise ValueError("dl and gfw must have the same length")
    if not set(np.unique(model)) <= {0, 1} or not set(np.unique(reference)) <= {0, 1}:
        raise ValueError("labels must be binary 0/1")
    quadrants = np.full(model.shape, "Q4", dtype="<U2")
    quadrants[(model == 1) & (reference == 1)] = "Q1"
    quadrants[(model == 0) & (reference == 1)] = "Q2"
    quadrants[(model == 1) & (reference == 0)] = "Q3"
    return quadrants


def quadrant_counts(dl: Sequence[int], gfw: Sequence[int]) -> dict[str, int]:
    quadrants = classify_quadrants(dl, gfw)
    return {name: int(np.sum(quadrants == name)) for name in ("Q1", "Q2", "Q3", "Q4")}


def agreement_metrics(counts: dict[str, int]) -> dict[str, float]:
    """IoU, Dice, omission discrepancy rate and commission discrepancy rate."""
    q1, q2, q3, q4 = (int(counts.get(k, 0)) for k in ("Q1", "Q2", "Q3", "Q4"))
    union = q1 + q2 + q3
    iou = q1 / union if union else 0.0
    dice = 2 * q1 / (2 * q1 + q2 + q3) if (2 * q1 + q2 + q3) else 0.0
    odr = q2 / (q1 + q2) if (q1 + q2) else 0.0
    cdr = q3 / (q1 + q3) if (q1 + q3) else 0.0
    total = q1 + q2 + q3 + q4
    return {
        "iou": float(iou),
        "dice": float(dice),
        "omission_discrepancy_rate": float(odr),
        "commission_discrepancy_rate": float(cdr),
        "agreement_rate": float((q1 + q4) / total) if total else 0.0,
        "q1_share_of_loss": float(q1 / union) if union else 0.0,
    }


def driver_attribution(df: pd.DataFrame, quadrant: str = "Q1") -> dict[str, float]:
    """Percentage of confirmed conversions by class at T2, inside Q1 by default."""
    subset = df[df["gap_quadrant"] == quadrant] if "gap_quadrant" in df else df
    if subset.empty:
        return {}
    counts = subset["class_T2"].value_counts().to_dict()
    total = sum(counts.values())
    return {
        name: float(100.0 * counts[name] / total)
        for name in EUROSAT_CLASSES
        if name in ANTHROPOGENIC_CLASSES and name in counts
    }


def gap_summary(
    df: pd.DataFrame,
    moran_permutations: int = 0,
    seed: int = 42,
) -> dict[str, Any]:
    """Complete quantitative gap report for a tile table."""
    required = {"dl_deforestation", "gfw_deforestation"}
    missing = required - set(df.columns)
    if missing:
        raise ValueError(f"Missing columns: {sorted(missing)}")

    dl = df["dl_deforestation"].to_numpy().astype(int)
    gfw = df["gfw_deforestation"].to_numpy().astype(int)
    counts = quadrant_counts(dl, gfw)
    metrics = agreement_metrics(counts)
    mcnemar = mcnemar_from_arrays(dl, gfw)

    area_ha = float(df["area_hectares"].iloc[0]) if "area_hectares" in df and len(df) else 40.96
    quadrant_area = {name: float(count * area_ha) for name, count in counts.items()}

    summary: dict[str, Any] = {
        "n_tiles": int(len(df)),
        "tile_area_ha": area_ha,
        "quadrant_counts": counts,
        "quadrant_area_ha": quadrant_area,
        "quadrant_descriptions": QUADRANT_DESCRIPTIONS,
        "metrics": metrics,
        "mcnemar": mcnemar,
        "driver_attribution_Q1": driver_attribution(df, "Q1"),
    }

    if "dl_defor_score" in df and len(df) > 1:
        from src.evaluation.metrics import roc_auc_score_safe

        summary["change_score_auc"] = roc_auc_score_safe(gfw, df["dl_defor_score"].to_numpy())

    if moran_permutations and "row" in df and "col" in df:
        summary["morans_i"] = _moran_on_tile_grid(df, moran_permutations, seed)
    return summary


def _moran_on_tile_grid(df: pd.DataFrame, permutations: int, seed: int) -> dict[str, float]:
    """Build a dense tile raster from (row, col) and compute Moran's I of disagreement."""
    rows = df["row"].to_numpy().astype(int)
    cols = df["col"].to_numpy().astype(int)
    r_index = {value: i for i, value in enumerate(sorted(set(rows)))}
    c_index = {value: i for i, value in enumerate(sorted(set(cols)))}
    grid = np.full((len(r_index), len(c_index)), np.nan)
    disagreement = np.abs(df["dl_deforestation"].to_numpy().astype(int)
                          - df["gfw_deforestation"].to_numpy().astype(int))
    for value, r, c in zip(disagreement, rows, cols, strict=True):
        grid[r_index[r], c_index[c]] = value

    if np.isnan(grid).any():
        grid = np.nan_to_num(grid, nan=0.0)
    weights = queen_weights(grid.shape)
    return moran_permutation_test(grid.reshape(-1), weights, permutations=permutations, seed=seed)
