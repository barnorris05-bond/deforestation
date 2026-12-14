"""TDD gate: percentile stretch and T1/T2 radiometric matching."""

from __future__ import annotations

import numpy as np
import pytest

from src.geospatial.radiometry import (
    band_percentiles,
    match_percentiles,
    percentile_stretch,
    reflectance_to_uint8,
    to_uint8,
)


def test_stretch_outputs_uint8_range():
    rng = np.random.default_rng(0)
    image = rng.integers(100, 9000, size=(32, 32, 3)).astype(np.uint16)
    out = percentile_stretch(image)
    assert out.dtype == np.uint8
    assert out.shape == image.shape
    assert out.min() >= 0 and out.max() <= 255
    assert out[..., 0].max() == 255


def test_stretch_keeps_nodata_zero():
    image = np.zeros((16, 16, 3), dtype=np.uint16)
    image[4:12, 4:12, :] = np.arange(1, 65).reshape(8, 8, 1) * 60
    out = percentile_stretch(image)
    assert (out[:4, :, :] == 0).all()
    assert out[4:12, 4:12, :].max() > 0


def test_constant_band_does_not_divide_by_zero():
    image = np.full((8, 8, 3), 500, dtype=np.uint16)
    out = percentile_stretch(image)
    assert (out == 0).all()


def test_stretch_rejects_bad_percentiles():
    with pytest.raises(ValueError):
        percentile_stretch(np.zeros((4, 4, 3), dtype=np.uint16), p_low=90, p_high=10)
    with pytest.raises(ValueError):
        percentile_stretch(np.zeros((4, 4), dtype=np.uint16))


def test_monotonic_mapping():
    image = np.zeros((4, 4, 3), dtype=np.uint16)
    image[..., 0] = np.arange(16).reshape(4, 4) * 100
    out = percentile_stretch(image)[..., 0]
    flat = out.reshape(-1)
    assert np.all(np.diff(flat) >= 0)


def test_band_percentiles_shape():
    image = np.random.default_rng(1).integers(1, 1000, size=(10, 12, 3)).astype(np.uint16)
    result = band_percentiles(image, (2, 98))
    assert result.shape == (3, 2)
    assert np.all(result[:, 1] >= result[:, 0])


def test_match_percentiles_equalizes_band_means():
    rng = np.random.default_rng(2)
    t1 = rng.uniform(500, 3000, size=(32, 32, 3))
    t2 = t1 * 1.4 + rng.normal(0, 30, t1.shape)
    matched = match_percentiles(t2, t1)
    assert matched.shape == t1.shape
    for band in range(3):
        assert matched[..., band].mean() == pytest.approx(t1[..., band].mean(), rel=0.05)
    assert matched.min() >= 0


def test_match_percentiles_keeps_zero_pixels():
    t1 = np.full((8, 8, 3), 1000.0)
    t2 = np.full((8, 8, 3), 2000.0)
    t2[0, 0, :] = 0.0
    matched = match_percentiles(t2, t1)
    assert matched[0, 0, 0] == pytest.approx(0.0, abs=1e-6)


def test_match_percentiles_rejects_mismatched_bands():
    with pytest.raises(ValueError):
        match_percentiles(np.zeros((4, 4, 3)), np.zeros((4, 4, 4)))


def test_reflectance_pair_stretched_and_aligned():
    rng = np.random.default_rng(3)
    t1 = rng.integers(400, 4000, size=(64, 64, 3)).astype(np.uint16)
    t2 = np.clip(t1 * 1.3 + 200, 0, 10000).astype(np.uint16)
    a, b = reflectance_to_uint8(t1, t2)
    assert a.dtype == b.dtype == np.uint8
    assert a.shape == b.shape == t1.shape
    for band in range(3):
        assert abs(float(a[..., band].mean()) - float(b[..., band].mean())) < 20


def test_to_uint8_clips():
    out = to_uint8(np.array([-5.0, 12.6, 400.0]))
    assert out.tolist() == [0, 13, 255]
