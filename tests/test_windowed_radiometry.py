"""TDD gate: windowed radiometry helpers used by the streaming inference path."""

from __future__ import annotations

import numpy as np
import pytest

from src.geospatial.radiometry import (
    band_bounds,
    common_band_bounds,
    match_bounds,
    stretch_uint8,
)


def test_band_bounds_matches_percentile_stretch():
    rng = np.random.default_rng(0)
    image = rng.integers(1, 10_000, size=(20, 20, 3)).astype(np.float32)
    lower, upper = band_bounds(image)
    assert lower.shape == (3,) and upper.shape == (3,)
    assert (upper > lower).all()

    stretched = stretch_uint8(image, lower, upper)
    assert stretched.dtype == np.uint8
    assert stretched.min() == 0 and stretched.max() == 255
    # The P2 pixel lands at 0 and the P98 pixel at 255.
    for band in range(3):
        flat = image[:, :, band].ravel()
        assert stretched[:, :, band].ravel()[flat.argmin()] <= 1
        assert stretched[:, :, band].ravel()[flat.argmax()] >= 254


def test_stretch_uint8_keeps_nodata_zero():
    image = np.full((4, 4, 1), 5000.0, dtype=np.float32)
    image[:, :, 0][0, 0] = 0.0
    out = stretch_uint8(image, np.array([100.0]), np.array([9000.0]))
    assert out[0, 0, 0] == 0
    assert out[1, 1, 0] == round((5000.0 - 100.0) / (9000.0 - 100.0) * 255.0)


def test_match_bounds_aligns_distributions():
    rng = np.random.default_rng(1)
    source = rng.integers(0, 4_000, size=(30, 30, 2)).astype(np.float32)
    reference = rng.integers(1_000, 9_000, size=(30, 30, 2)).astype(np.float32)
    src_lo, src_hi = band_bounds(source, nodata=-1)
    ref_lo, ref_hi = band_bounds(reference, nodata=-1)
    matched = match_bounds(source, src_lo, src_hi, ref_lo, ref_hi)
    out_lo, out_hi = band_bounds(matched, nodata=-1)
    assert out_lo == pytest.approx(ref_lo, abs=1e-3)
    assert out_hi == pytest.approx(ref_hi, abs=1e-3)
    assert matched.min() >= 0.0


def test_common_band_bounds_uses_one_scale_for_all_bands():
    """RGB keeps one scale so band ratios (colour) survive the stretch."""
    rng = np.random.default_rng(2)
    # Bands sit on very different absolute levels.
    image = np.stack(
        [
            rng.integers(1_000, 3_000, size=(20, 20)).astype(np.float32),
            rng.integers(5_000, 7_000, size=(20, 20)).astype(np.float32),
            rng.integers(9_000, 10_000, size=(20, 20)).astype(np.float32),
        ],
        axis=-1,
    )
    lower, upper = common_band_bounds(image)
    assert lower.shape == (1,) and upper.shape == (1,)
    # A single shared span covers the whole image.
    assert lower[0] == pytest.approx(np.percentile(image, 2))
    assert upper[0] == pytest.approx(np.percentile(image, 98))


def test_common_scale_preserves_colour_ratio():
    """Per-band stretching flattens colour; a shared scale keeps it."""
    # A blue-ish pixel: strong blue, weak red.
    pixel = np.array([[[1000.0, 3000.0, 5000.0]]], dtype=np.float32)
    image = np.concatenate([pixel, pixel], axis=0)  # two identical pixels

    per_band_lo, per_band_hi = band_bounds(image)
    per_band = stretch_uint8(image, per_band_lo, per_band_hi)
    common_lo, common_hi = common_band_bounds(image)
    common = stretch_uint8(image, common_lo, common_hi)

    # With a shared scale the blue stays dominant over red.
    assert common[0, 0, 2] > common[0, 0, 0]
    # Per-band stretching can invert the ratio; the shared scale cannot.
    assert common[0, 0, 2] - common[0, 0, 0] >= per_band[0, 0, 2] - per_band[0, 0, 0]


def test_stretch_uint8_zero_span_band_collapses_to_zero():
    """A constant band has no contrast; like ``percentile_stretch`` it maps to 0."""
    image = np.full((2, 2, 1), 42.0, dtype=np.float32)
    out = stretch_uint8(image, np.array([42.0]), np.array([42.0]))
    assert out.max() == 0
