"""TDD gate: Hansen tree-cover thresholds and loss-year windowing."""

from __future__ import annotations

import numpy as np
import pytest

from src.analysis.hansen import (
    aggregate_tiles,
    calendar_year_to_lossyear,
    gfw_label,
    hansen_year_range,
    lossyear_to_calendar_year,
    resample_nearest,
    tile_statistics,
)


def test_lossyear_encoding_roundtrip():
    years = np.array([0, 2001, 2017, 2024])
    encoded = calendar_year_to_lossyear(years)
    assert encoded.tolist() == [0, 1, 17, 24]
    assert lossyear_to_calendar_year(encoded).tolist() == years.tolist()


def test_tile_statistics_baseline_and_loss():
    treecover = np.full((4, 4), 80, dtype=np.uint8)
    lossyear = np.zeros((4, 4), dtype=np.uint8)
    lossyear[0, :2] = 19  # 2/16 pixels lost in 2019 (inside the window)
    lossyear[3, 3] = 5  # 2005, before T1
    stats = tile_statistics(treecover, lossyear, year_t1=2017, year_t2=2024)
    assert stats["loss_fraction"] == pytest.approx(2 / 16)
    # The 2005 pixel is no longer forest by 2017, so baseline is 15/16.
    assert stats["baseline_forest_fraction"] == pytest.approx(15 / 16)


def test_loss_outside_window_is_ignored():
    treecover = np.full((4, 4), 80, dtype=np.uint8)
    lossyear = np.zeros((4, 4), dtype=np.uint8)
    lossyear[0, 0] = 25  # 2025, after T2
    lossyear[0, 1] = 10  # 2010, before T1
    stats = tile_statistics(treecover, lossyear, 2017, 2024)
    assert stats["loss_fraction"] == 0.0


def test_non_forest_pixels_excluded_from_loss():
    treecover = np.full((4, 4), 10, dtype=np.uint8)  # below 30% canopy
    lossyear = np.zeros((4, 4), dtype=np.uint8)
    lossyear[0, 0] = 19
    stats = tile_statistics(treecover, lossyear, 2017, 2024)
    assert stats["loss_fraction"] == 0.0
    assert stats["baseline_forest_fraction"] == 0.0


def test_tile_statistics_rejects_bad_shapes_and_years():
    with pytest.raises(ValueError):
        tile_statistics(np.zeros((4, 4)), np.zeros((3, 3)), 2017, 2024)
    with pytest.raises(ValueError):
        tile_statistics(np.zeros((4, 4)), np.zeros((4, 4)), 2024, 2017)


def test_gfw_label_threshold():
    assert gfw_label(0.25, 0.20) == 1
    assert gfw_label(0.19, 0.20) == 0


def test_aggregate_tiles_creates_one_row_per_tile():
    treecover = np.full((128, 128), 60, dtype=np.uint8)
    lossyear = np.zeros((128, 128), dtype=np.uint8)
    df = aggregate_tiles(treecover, lossyear, 2017, 2024, patch_size=64, stride=64)
    assert len(df) == 4
    assert set(df.columns) >= {"row", "col", "baseline_forest_fraction", "loss_fraction", "gfw_deforestation"}


def test_resample_nearest_preserves_values():
    source = np.arange(16).reshape(4, 4)
    out = resample_nearest(source, (8, 8))
    assert out.shape == (8, 8)
    assert out[0, 0] == 0 and out[-1, -1] == 15
    assert set(np.unique(out)) <= set(np.unique(source))


def test_hansen_year_range():
    lossyear = np.array([[0, 19, 19, 0], [0, 24, 0, 0]], dtype=np.uint8)
    info = hansen_year_range(lossyear)
    assert info == {"min_year": 2019, "max_year": 2024, "n_loss_pixels": 3}
    assert hansen_year_range(np.zeros((2, 2), dtype=np.uint8))["n_loss_pixels"] == 0
