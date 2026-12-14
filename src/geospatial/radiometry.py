"""Radiometric domain adaptation from 16-bit BOA reflectance to EuroSAT uint8.

Two operations are needed:
``percentile_stretch`` maps raw Sentinel-2 reflectance (0..10000) to 0..255 with a
2nd-98th percentile contrast stretch; ``match_percentiles`` additionally snaps the
T2 distribution onto the T1 distribution so that illumination differences between
dates do not masquerade as land-cover change (Section 10.3).
"""

from __future__ import annotations

from collections.abc import Iterable

import numpy as np


def percentile_stretch(
    image: np.ndarray,
    p_low: float = 2.0,
    p_high: float = 98.0,
    nodata: int = 0,
) -> np.ndarray:
    """Stretch an (H, W, B) array into uint8 [0, 255] per band.

    Zero pixels (nodata / masked cloud) are excluded from the percentile estimate
    and pass through as zero, so the cloud mask is preserved.
    """
    image = np.asarray(image)
    if image.ndim != 3:
        raise ValueError("image must be (H, W, B)")
    if not 0.0 <= p_low < p_high <= 100.0:
        raise ValueError("Require 0 <= p_low < p_high <= 100")

    out = np.zeros(image.shape, dtype=np.uint8)
    for band in range(image.shape[2]):
        channel = image[:, :, band].astype(np.float64)
        valid = channel[channel != nodata]
        if valid.size == 0:
            continue
        lo, hi = np.percentile(valid, [p_low, p_high])
        if hi - lo < 1e-9:
            out[:, :, band] = 0
            continue
        normalized = np.clip((channel - lo) / (hi - lo), 0.0, 1.0)
        normalized[channel == nodata] = 0.0
        out[:, :, band] = np.round(normalized * 255.0).astype(np.uint8)
    return out


def band_percentiles(image: np.ndarray, percentiles: Iterable[float] = (2, 98)) -> np.ndarray:
    """Per-band percentile values for valid pixels, shaped (B, len(percentiles))."""
    image = np.asarray(image)
    out = np.zeros((image.shape[2], len(list(percentiles))), dtype=np.float64)
    for band in range(image.shape[2]):
        channel = image[:, :, band].astype(np.float64)
        valid = channel[channel != 0]
        if valid.size:
            out[band] = np.percentile(valid, list(percentiles))
    return out


def match_percentiles(
    source: np.ndarray,
    reference: np.ndarray,
    p_low: float = 2.0,
    p_high: float = 98.0,
) -> np.ndarray:
    """Linear (percentile) radiometric matching of ``source`` onto ``reference``.

    Each band maps the source P2/P98 range onto the reference P2/P98 range, which
    removes uniform haze and sun-angle drift between acquisition dates.
    """
    source = np.asarray(source, dtype=np.float64)
    reference = np.asarray(reference, dtype=np.float64)
    if source.ndim != 3 or reference.ndim != 3:
        raise ValueError("source and reference must be (H, W, B)")
    if source.shape[2] != reference.shape[2]:
        raise ValueError("source and reference must have the same number of bands")

    out = np.zeros_like(source)
    for band in range(source.shape[2]):
        src, ref = source[:, :, band], reference[:, :, band]
        src_valid, ref_valid = src[src != 0], ref[ref != 0]
        if src_valid.size == 0 or ref_valid.size == 0:
            continue
        s_lo, s_hi = np.percentile(src_valid, [p_low, p_high])
        r_lo, r_hi = np.percentile(ref_valid, [p_low, p_high])
        if s_hi - s_lo < 1e-9:
            out[:, :, band] = src
            continue
        out[:, :, band] = r_lo + (src - s_lo) * (r_hi - r_lo) / (s_hi - s_lo)
    return np.clip(out, 0.0, None)


def to_uint8(image: np.ndarray) -> np.ndarray:
    """Clip a float image in [0, 255] to uint8."""
    return np.clip(np.round(np.asarray(image)), 0, 255).astype(np.uint8)


def reflectance_to_uint8(
    t1: np.ndarray, t2: np.ndarray, p_low: float = 2.0, p_high: float = 98.0
) -> tuple[np.ndarray, np.ndarray]:
    """Percentile-stretch T1, then match T2 onto T1, both as uint8 RGB."""
    t1_stretched = percentile_stretch(t1, p_low, p_high)
    t2_matched = match_percentiles(t2.astype(np.float64), t1.astype(np.float64), p_low, p_high)
    return t1_stretched, percentile_stretch(t2_matched, p_low, p_high)


def band_bounds(
    image: np.ndarray, p_low: float = 2.0, p_high: float = 98.0, nodata: int = 0
) -> tuple[np.ndarray, np.ndarray]:
    """Per-band (P2, P98) of the valid pixels, shaped (B,) each.

    Used by the windowed reader: bounds come from a decimated overview once, then
    every raster window is stretched with the same constants.

    For 3-band RGB input, prefer :func:`common_band_bounds`. Per-band stretching
    changes the ratio between bands and therefore the colour, which a model
    trained on RGB photos does not expect.
    """
    """Per-band (P2, P98) of the valid pixels, shaped (B,) each.

    Used by the windowed reader: bounds come from a decimated overview once, then
    every raster window is stretched with the same constants.
    """
    image = np.asarray(image)
    if image.ndim != 3:
        raise ValueError("image must be (H, W, B)")
    lower = np.zeros(image.shape[2], dtype=np.float64)
    upper = np.zeros(image.shape[2], dtype=np.float64)
    for band in range(image.shape[2]):
        channel = image[:, :, band].astype(np.float64)
        valid = channel[channel != nodata]
        if valid.size == 0:
            upper[band] = 1.0
            continue
        lower[band], upper[band] = np.percentile(valid, [p_low, p_high])
    return lower, upper


def common_band_bounds(
    image: np.ndarray, p_low: float = 2.0, p_high: float = 98.0, nodata: int = 0
) -> tuple[np.ndarray, np.ndarray]:
    """One (P2, P98) shared by every band, shaped (1,) each.

    Use this for 3-band RGB input: a single scale keeps the band ratios, so the
    colours stay like the photos the model was trained on. Per-band bounds
    brighten and darken bands independently and flatten the colour.
    """
    image = np.asarray(image)
    if image.ndim != 3:
        raise ValueError("image must be (H, W, B)")
    valid = image[image != nodata]
    if valid.size == 0:
        return np.array([0.0]), np.array([1.0])
    lo, hi = np.percentile(valid.astype(np.float64), [p_low, p_high])
    if hi - lo < 1e-9:
        return np.array([float(lo)]), np.array([float(lo) + 1.0])
    return np.array([float(lo)]), np.array([float(hi)])


def stretch_uint8(
    image: np.ndarray, lower: np.ndarray, upper: np.ndarray, nodata: int = 0
) -> np.ndarray:
    """Linear stretch to uint8 using pre-computed (P2, P98) bounds.

    ``lower``/``upper`` may hold one value per band or a single shared value.
    With a single shared value the same scale is applied to every band, which
    keeps RGB colours intact.
    """
    """Linear per-band stretch to uint8 using pre-computed (P2, P98) bounds."""
    image = np.asarray(image, dtype=np.float64)
    lo = np.asarray(lower, dtype=np.float64)
    hi = np.asarray(upper, dtype=np.float64)
    span = np.where(hi - lo < 1e-9, 1.0, hi - lo)
    normalized = np.clip((image - lo) / span, 0.0, 1.0)
    normalized = np.where(image == nodata, 0.0, normalized)
    return np.round(normalized * 255.0).astype(np.uint8)


def match_bounds(
    image: np.ndarray,
    src_lower: np.ndarray,
    src_upper: np.ndarray,
    ref_lower: np.ndarray,
    ref_upper: np.ndarray,
) -> np.ndarray:
    """Map ``image`` so its (P2, P98) per band lands on the reference bounds."""
    image = np.asarray(image, dtype=np.float64)
    src_lo = np.asarray(src_lower, dtype=np.float64)
    src_hi = np.asarray(src_upper, dtype=np.float64)
    ref_lo = np.asarray(ref_lower, dtype=np.float64)
    ref_hi = np.asarray(ref_upper, dtype=np.float64)
    src_span = np.where(src_hi - src_lo < 1e-9, 1.0, src_hi - src_lo)
    matched = ref_lo + (image - src_lo) * (ref_hi - ref_lo) / src_span
    return np.clip(matched, 0.0, None)
