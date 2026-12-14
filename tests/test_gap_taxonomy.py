"""TDD gate: Q1-Q4 taxonomy, agreement metrics and full gap summary."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from src.analysis.gap_taxonomy import (
    agreement_metrics,
    classify_quadrants,
    driver_attribution,
    gap_summary,
    quadrant_counts,
)


def test_quadrant_assignment():
    dl = [1, 0, 1, 0]
    gfw = [1, 1, 0, 0]
    assert classify_quadrants(dl, gfw).tolist() == ["Q1", "Q2", "Q3", "Q4"]


def test_quadrant_counts_sum_to_n():
    rng = np.random.default_rng(0)
    dl = rng.integers(0, 2, 100)
    gfw = rng.integers(0, 2, 100)
    counts = quadrant_counts(dl, gfw)
    assert sum(counts.values()) == 100
    assert set(counts) == {"Q1", "Q2", "Q3", "Q4"}


def test_non_binary_labels_rejected():
    with pytest.raises(ValueError):
        classify_quadrants([0, 2], [0, 1])
    with pytest.raises(ValueError):
        classify_quadrants([0, 1], [0])


def test_agreement_metrics_closed_form():
    counts = {"Q1": 30, "Q2": 10, "Q3": 20, "Q4": 40}
    metrics = agreement_metrics(counts)
    assert metrics["iou"] == pytest.approx(30 / 60)
    assert metrics["dice"] == pytest.approx(60 / 90)
    assert metrics["omission_discrepancy_rate"] == pytest.approx(10 / 40)
    assert metrics["commission_discrepancy_rate"] == pytest.approx(20 / 50)
    assert metrics["agreement_rate"] == pytest.approx(70 / 100)


def test_agreement_metrics_empty_counts():
    metrics = agreement_metrics({"Q1": 0, "Q2": 0, "Q3": 0, "Q4": 0})
    assert metrics["iou"] == 0.0
    assert metrics["agreement_rate"] == 0.0


def _tile_frame(n=36, seed=0):
    rng = np.random.default_rng(seed)
    dl = rng.integers(0, 2, n)
    gfw = rng.integers(0, 2, n)
    classes = np.where(dl == 1, rng.choice(["Pasture", "AnnualCrop", "Highway"], n), "Forest")
    return pd.DataFrame(
        {
            "row": np.repeat(np.arange(0, 6 * 4, 4), 6)[:n],
            "col": np.tile(np.arange(0, 6 * 4, 4), 6)[:n],
            "dl_deforestation": dl,
            "gfw_deforestation": gfw,
            "dl_defor_score": rng.random(n),
            "class_T1": "Forest",
            "class_T2": classes,
            "gap_quadrant": classify_quadrants(dl, gfw),
            "area_hectares": 40.96,
        }
    )


def test_gap_summary_structure():
    df = _tile_frame()
    summary = gap_summary(df, moran_permutations=0)
    assert summary["n_tiles"] == len(df)
    assert summary["tile_area_ha"] == pytest.approx(40.96)
    assert set(summary["metrics"]) >= {"iou", "dice", "omission_discrepancy_rate"}
    assert "mcnemar" in summary and "p_value" in summary["mcnemar"]
    assert summary["quadrant_area_ha"]["Q1"] == pytest.approx(40.96 * summary["quadrant_counts"]["Q1"])
    assert 0.0 <= summary["change_score_auc"] <= 1.0


def test_gap_summary_moran_runs_on_grid():
    df = _tile_frame()
    summary = gap_summary(df, moran_permutations=49, seed=1)
    assert "morans_i" in summary
    assert -1.0 <= summary["morans_i"]["I"] <= 1.0


def test_gap_summary_requires_labels():
    with pytest.raises(ValueError):
        gap_summary(pd.DataFrame({"class_T1": ["Forest"]}))


def test_driver_attribution_percentages():
    df = pd.DataFrame(
        {
            "gap_quadrant": ["Q1"] * 4,
            "class_T2": ["Pasture", "Pasture", "AnnualCrop", "Highway"],
            "dl_deforestation": 1,
            "gfw_deforestation": 1,
            "area_hectares": 40.96,
        }
    )
    shares = driver_attribution(df, "Q1")
    assert shares["Pasture"] == pytest.approx(50.0)
    assert shares["AnnualCrop"] == pytest.approx(25.0)
    assert shares["Highway"] == pytest.approx(25.0)
    assert "Forest" not in shares
