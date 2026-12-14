"""Hansen Global Forest Change ingestion and tile-level aggregation (Section 12)."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

from src.geospatial.tiling import patch_grid


def lossyear_to_calendar_year(lossyear: np.ndarray) -> np.ndarray:
    """Hansen encodes 1..24 as 2001..2024; 0 means no loss."""
    ly = np.asarray(lossyear).astype(np.int32)
    return np.where(ly > 0, ly + 2000, 0)


def calendar_year_to_lossyear(years: np.ndarray) -> np.ndarray:
    y = np.asarray(years).astype(np.int32)
    return np.where(y > 2000, y - 2000, 0).astype(np.uint8)


def tile_statistics(
    treecover: np.ndarray,
    lossyear: np.ndarray,
    year_t1: int,
    year_t2: int,
    treecover_threshold: float = 30.0,
) -> dict[str, float]:
    """Baseline forest fraction and official loss fraction for one tile."""
    treecover = np.asarray(treecover)
    lossyear = np.asarray(lossyear)
    if treecover.shape != lossyear.shape:
        raise ValueError("treecover and lossyear must have the same shape")
    if year_t2 <= year_t1:
        raise ValueError("T2 must be after T1")

    forest = treecover >= treecover_threshold
    ly_start, ly_end = year_t1 - 2000, year_t2 - 2000
    baseline = forest & ((lossyear == 0) | (lossyear > ly_start))
    loss = forest & (lossyear > ly_start) & (lossyear <= ly_end)
    return {
        "baseline_forest_fraction": float(baseline.mean()) if treecover.size else 0.0,
        "loss_fraction": float(loss.mean()) if treecover.size else 0.0,
        "tile_forest_pixels": int(baseline.sum()),
        "tile_loss_pixels": int(loss.sum()),
    }


def gfw_label(loss_fraction: float, threshold: float = 0.20) -> int:
    """Binary GFW tile label, ``1`` when loss exceeds the area threshold."""
    return int(loss_fraction >= threshold)


def aggregate_tiles(
    treecover: np.ndarray,
    lossyear: np.ndarray,
    year_t1: int,
    year_t2: int,
    patch_size: int = 64,
    stride: int = 64,
    treecover_threshold: float = 30.0,
    loss_threshold: float = 0.20,
) -> pd.DataFrame:
    """Tile-level Hansen statistics for a resampled (10 m) Hansen grid."""
    if treecover.shape != lossyear.shape:
        raise ValueError("treecover and lossyear must have the same shape")
    rows = []
    for r, c in patch_grid(treecover.shape[0], treecover.shape[1], patch_size, stride):
        stats = tile_statistics(
            treecover[r : r + patch_size, c : c + patch_size],
            lossyear[r : r + patch_size, c : c + patch_size],
            year_t1,
            year_t2,
            treecover_threshold,
        )
        stats.update(
            {
                "row": r,
                "col": c,
                "gfw_deforestation": gfw_label(stats["loss_fraction"], loss_threshold),
            }
        )
        rows.append(stats)
    return pd.DataFrame(rows)


def resample_nearest(array: np.ndarray, shape: tuple[int, int]) -> np.ndarray:
    """Nearest-neighbour resample to ``shape`` (numpy-only, for tests and previews)."""
    array = np.asarray(array)
    rows = (np.arange(shape[0]) * array.shape[0] / shape[0]).astype(np.int64)
    cols = (np.arange(shape[1]) * array.shape[1] / shape[1]).astype(np.int64)
    return array[np.ix_(rows, cols)]


def read_hansen(path: str | Path) -> tuple[np.ndarray, np.ndarray]:
    """Read band 1 (treecover2000) and band 2 (lossyear) from a Hansen GeoTIFF."""
    import rasterio

    with rasterio.open(path) as src:
        treecover = src.read(1)
        lossyear = src.read(2)
    return treecover, lossyear


def hansen_year_range(lossyear: np.ndarray) -> dict[str, int]:
    """Observed loss years present in a raster, for sanity checks."""
    years = lossyear_to_calendar_year(lossyear)
    observed = years[years > 0]
    if observed.size == 0:
        return {"min_year": 0, "max_year": 0, "n_loss_pixels": 0}
    return {
        "min_year": int(observed.min()),
        "max_year": int(observed.max()),
        "n_loss_pixels": int(observed.size),
    }
