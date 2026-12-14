"""TDD gate: patch grid arithmetic, tile footprint and probability stitching."""

from __future__ import annotations

import numpy as np
import pytest

from src.geospatial.tiling import (
    patch_center_xy,
    patch_grid,
    stitch_probabilities,
    tile_area_hectares,
    tile_coordinates_for_shape,
    valid_tile,
)


def test_non_overlapping_grid_count():
    coords = patch_grid(256, 256, 64, 64)
    assert len(coords) == 16
    assert coords[0] == (0, 0)
    assert coords[-1] == (192, 192)


def test_overlapping_grid_count():
    coords = patch_grid(256, 256, 64, 32)
    assert len(coords) == 7 * 7  # rows at 0..192 step 32


def test_partial_tile_is_excluded():
    assert patch_grid(100, 100, 64, 32) == [(0, 0), (0, 32), (32, 0), (32, 32)]
    assert patch_grid(32, 32, 64, 32) == []


def test_tile_coordinates_truncation():
    coords = tile_coordinates_for_shape((512, 512), 64, 64, max_tiles=5)
    assert len(coords) == 5
    assert coords[0] == (0, 0)


def test_invalid_grid_parameters():
    with pytest.raises(ValueError):
        patch_grid(128, 128, 0, 64)
    with pytest.raises(ValueError):
        patch_grid(128, 128, 64, -1)


def test_tile_area_is_40_96_hectares():
    assert tile_area_hectares(64, 10.0) == pytest.approx(40.96)
    assert tile_area_hectares(32, 10.0) == pytest.approx(10.24)


def test_valid_tile_rejects_nodata():
    raster = np.full((64, 64, 3), 100, dtype=np.uint8)
    assert valid_tile(raster, 0, 0, 64)
    raster[:, :, :] = 0
    assert not valid_tile(raster, 0, 0, 64)


def test_valid_tile_threshold():
    raster = np.full((64, 64, 3), 100, dtype=np.uint8)
    raster[:20, :, :] = 0  # 31% nodata
    assert not valid_tile(raster, 0, 0, 64)
    assert valid_tile(raster, 0, 0, 64, nodata_fraction=0.5)


def test_stitch_averages_overlaps():
    shape = (64, 64)
    coords = [(0, 0), (0, 16)]  # 50% overlap over columns 16..31
    probs = np.array([[0.8, 0.2], [0.4, 0.6]])
    stitched, counts = stitch_probabilities(probs, coords, shape, patch_size=32)
    assert stitched.shape == (64, 64, 2)
    assert counts[0, 0] == 1
    assert counts[0, 20] == 2
    assert stitched[0, 20, 0] == pytest.approx(0.6)
    assert np.allclose(stitched[0, 0], [0.8, 0.2])


def test_stitch_length_mismatch():
    with pytest.raises(ValueError):
        stitch_probabilities(np.zeros((2, 3)), [(0, 0)], (32, 32), 32)


def test_patch_center_geographic_coordinates():
    from rasterio.transform import from_origin

    transform = from_origin(300000.0, 8850000.0, 10.0, 10.0)
    x, y = patch_center_xy(transform, 0, 0, 64)
    assert x == pytest.approx(300000.0 + 320.0)
    assert y == pytest.approx(8850000.0 - 320.0)
