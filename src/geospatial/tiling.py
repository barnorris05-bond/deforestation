"""Patch-grid construction and softmax stitching (Section 11.1).

A 64 px tile at 10 m GSD is 640 m x 640 m (40.96 ha). A 32 px stride gives 50%
overlap, which removes patch-boundary artefacts and doubles the spatial detail
of the resulting probability map.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence

import numpy as np


def patch_grid(height: int, width: int, patch_size: int = 64, stride: int = 64) -> list[tuple[int, int]]:
    """Top-left coordinates of every fully contained patch, row-major."""
    if patch_size <= 0 or stride <= 0:
        raise ValueError("patch_size and stride must be positive")
    if height < patch_size or width < patch_size:
        return []
    rows = range(0, height - patch_size + 1, stride)
    cols = range(0, width - patch_size + 1, stride)
    return [(r, c) for r in rows for c in cols]


def tile_coordinates_for_shape(
    shape: tuple[int, int], patch_size: int = 64, stride: int = 64, max_tiles: int | None = None
) -> list[tuple[int, int]]:
    """Grid coordinates for a raster shape ``(H, W)``, optionally truncated."""
    coords = patch_grid(shape[0], shape[1], patch_size, stride)
    return coords[:max_tiles] if max_tiles is not None else coords


def valid_tile(array: np.ndarray, r: int, c: int, patch_size: int, nodata_fraction: float = 0.10) -> bool:
    """Reject tiles whose border or body is mostly nodata/cloud."""
    patch = array[r : r + patch_size, c : c + patch_size]
    if patch.size == 0:
        return False
    invalid = float(np.mean(np.all(patch == 0, axis=-1))) if patch.ndim == 3 else float(np.mean(patch == 0))
    return invalid <= nodata_fraction


def filter_valid_tiles(
    array: np.ndarray,
    coords: Iterable[tuple[int, int]],
    patch_size: int = 64,
    nodata_fraction: float = 0.10,
) -> list[tuple[int, int]]:
    return [(r, c) for (r, c) in coords if valid_tile(array, r, c, patch_size, nodata_fraction)]


def patch_center_xy(transform, r: int, c: int, patch_size: int) -> tuple[float, float]:
    """Geographic centre of a tile given an affine ``transform`` (no rasterio needed)."""
    row = r + patch_size / 2.0
    col = c + patch_size / 2.0
    x = transform.c + transform.a * col + transform.b * row
    y = transform.f + transform.d * col + transform.e * row
    return float(x), float(y)


def tile_area_hectares(patch_size: int = 64, gsd_m: float = 10.0) -> float:
    """Physical footprint of one tile in hectares (40.96 ha by default)."""
    return (patch_size * gsd_m) ** 2 / 10_000.0


def stitch_probabilities(
    probs: np.ndarray,
    coords: Sequence[tuple[int, int]],
    shape: tuple[int, int],
    patch_size: int = 64,
) -> tuple[np.ndarray, np.ndarray]:
    """Average overlapping softmax vectors into a (H, W, C) map and a coverage map."""
    probs = np.asarray(probs, dtype=np.float64)
    if len(coords) != probs.shape[0]:
        raise ValueError("coords and probs length mismatch")
    num_classes = probs.shape[1]
    accum = np.zeros((shape[0], shape[1], num_classes), dtype=np.float64)
    counts = np.zeros(shape, dtype=np.float64)
    for (r, c), vector in zip(coords, probs, strict=True):
        accum[r : r + patch_size, c : c + patch_size, :] += vector
        counts[r : r + patch_size, c : c + patch_size] += 1.0
    covered = counts > 0
    stitched = np.zeros_like(accum)
    stitched[covered] = accum[covered] / counts[covered][:, None]
    return stitched, counts


def batched(items: Sequence, batch_size: int) -> Iterable[Sequence]:
    for start in range(0, len(items), batch_size):
        yield items[start : start + batch_size]
