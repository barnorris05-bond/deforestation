"""Sliding-window bi-temporal inference on co-registered Sentinel-2 GeoTIFFs.

Produces one row per 640 m tile: class and confidence at T1/T2, the deforestation
decision, the continuous change score, and the Hansen/GFW fractions for the same
footprint.

Memory policy (16 GB shared-RAM host): the Sentinel-2 scenes are never loaded
whole. ``run_from_files`` streams raster windows block by block, converts each
tile to a 224 px model input, predicts in batches and frees the block before the
next one. Only the 30 m Hansen layers (small) are read in full.
"""

from __future__ import annotations

import gc
from collections.abc import Sequence
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from src.data.split import EUROSAT_CLASSES, FOREST_IDX
from src.data.transforms import IMAGENET_MEAN, IMAGENET_STD
from src.geospatial.radiometry import (
    band_bounds,
    common_band_bounds,
    match_bounds,
    stretch_uint8,
)
from src.geospatial.tiling import (
    batched,
    filter_valid_tiles,
    patch_center_xy,
    patch_grid,
    tile_area_hectares,
)
from src.geospatial.transitions import deforestation_rule
from src.utils.logging import get_logger

log = get_logger("inference")

DEFAULT_BATCH_SIZE = 32
DEFAULT_BLOCK_ROWS = 1024


def read_raster(
    path: str | Path,
    window: tuple[int, int, int, int] | Any | None = None,
    bands: Sequence[int] | None = None,
) -> dict[str, Any]:
    """Read band 1..N (or ``bands``) as (H, W, B) plus transform, CRS and profile.

    ``window`` is a ``(row_off, col_off, height, width)`` tuple or a rasterio
    ``Window``, so a caller can read one block instead of the whole scene.
    """
    import rasterio
    from rasterio.windows import Window

    win = None
    if window is not None:
        win = window if isinstance(window, Window) else Window(*window)

    with rasterio.open(path) as src:
        indexes = list(bands) if bands is not None else list(range(1, src.count + 1))
        array = np.transpose(src.read(indexes, window=win), (1, 2, 0))
        transform = src.window_transform(win) if win is not None else src.transform
        return {
            "array": array,
            "transform": transform,
            "crs": src.crs,
            "profile": src.profile.copy(),
            "nodata": src.nodata,
        }


def align_array(
    source: np.ndarray,
    src_transform,
    src_crs,
    dst_transform,
    dst_crs,
    shape: tuple[int, int],
    resampling: str = "nearest",
) -> np.ndarray:
    """Reproject an in-memory band onto a destination grid of ``shape``."""
    from rasterio.warp import Resampling, reproject

    method = getattr(Resampling, resampling)
    destination = np.zeros(shape, dtype=np.float32)
    reproject(
        source=source,
        destination=destination,
        src_transform=src_transform,
        src_crs=src_crs,
        dst_transform=dst_transform,
        dst_crs=dst_crs,
        resampling=method,
    )
    return destination


def align_raster(
    path: str | Path,
    dst_transform,
    dst_crs,
    shape: tuple[int, int],
    band: int = 1,
    resampling: str = "nearest",
    src_window: tuple[int, int, int, int] | Any | None = None,
) -> np.ndarray:
    """Reproject one band of ``path`` onto the exact T1/T2 pixel grid."""
    import rasterio
    from rasterio.windows import Window

    win = None
    if src_window is not None:
        win = src_window if isinstance(src_window, Window) else Window(*src_window)
    with rasterio.open(path) as src:
        source = src.read(band, window=win)
        transform = src.window_transform(win) if win is not None else src.transform
        return align_array(source, transform, src.crs, dst_transform, dst_crs, shape, resampling)


def scene_band_bounds(
    path: str | Path,
    bands: Sequence[int] = (1, 2, 3),
    p_low: float = 2.0,
    p_high: float = 98.0,
        max_size: int = 1024,
    common_scale: bool = False,
) -> tuple[np.ndarray, np.ndarray]:
    """Per-band (P2, P98) from a decimated overview, without reading the scene."""
    import rasterio

    with rasterio.open(path) as src:
        scale = max(1, int(max(src.height, src.width) // max_size))
        out_shape = (len(bands), max(1, src.height // scale), max(1, src.width // scale))
        overview = np.transpose(src.read(list(bands), out_shape=out_shape), (1, 2, 0))
    if common_scale:
        return common_band_bounds(np.asarray(overview, dtype=np.float32), p_low, p_high)
    if common_scale:
        return common_band_bounds(np.asarray(overview, dtype=np.float32), p_low, p_high)
    return band_bounds(np.asarray(overview, dtype=np.float32), p_low, p_high)
    if common_scale:
        return common_band_bounds(np.asarray(overview, dtype=np.float32), p_low, p_high)
    return band_bounds(np.asarray(overview, dtype=np.float32), p_low, p_high)


def prepare_patches(
    rgb: np.ndarray, coords: Sequence[tuple[int, int]], patch_size: int = 64, out_size: int = 224
) -> np.ndarray:
    """Slice, bicubic-upsample and ImageNet-normalize tiles into (N, 3, S, S)."""
    tiles = np.stack(
        [np.ascontiguousarray(rgb[r : r + patch_size, c : c + patch_size]) for (r, c) in coords]
    )
    return normalize_tiles(tiles, out_size)


def normalize_tiles(tiles: np.ndarray, out_size: int = 224) -> np.ndarray:
    """(N, h, w, 3) uint8 tiles -> (N, 3, out, out) ImageNet-normalized float32."""
    from PIL import Image

    mean = np.asarray(IMAGENET_MEAN, dtype=np.float32)
    std = np.asarray(IMAGENET_STD, dtype=np.float32)
    batch = np.zeros((len(tiles), out_size, out_size, 3), dtype=np.float32)
    for i, crop in enumerate(tiles):
        image = Image.fromarray(np.ascontiguousarray(crop))
        batch[i] = np.asarray(
            image.resize((out_size, out_size), Image.Resampling.BICUBIC), dtype=np.float32
        )
    normalized = (batch / 255.0 - mean) / std
    return np.transpose(normalized, (0, 3, 1, 2))


def load_temperature(calibration_path: str | Path) -> float:
    """Read the temperature-scaling scalar written by ``scripts/evaluate.py``."""
    import json

    payload = json.loads(Path(calibration_path).read_text(encoding="utf-8"))
    temperature = float(payload["temperature"]) if "temperature" in payload else float(payload)
    if temperature <= 0:
        raise ValueError("temperature must be positive")
    return temperature


def predict_probabilities(
    model,
    patches: np.ndarray,
    device,
    batch_size: int = DEFAULT_BATCH_SIZE,
    temperature: float | None = None,
) -> np.ndarray:
    """Softmax probabilities for a stack of normalized patches.

    ``temperature`` applies the fitted post-hoc calibration (Guo et al., 2017).
    The argmax does not change, but the confidences become usable as evidence.
    """
    import torch

    divisor = 1.0 if temperature is None else float(temperature)
    model.eval()
    outputs: list[np.ndarray] = []
    with torch.no_grad():
        for start in range(0, patches.shape[0], batch_size):
            batch = torch.from_numpy(patches[start : start + batch_size]).float().to(device)
            logits = model(batch)
            outputs.append(torch.softmax(logits / divisor, dim=1).cpu().numpy())
            del batch, logits
    gc.collect()
    return np.concatenate(outputs, axis=0) if outputs else np.zeros((0, 10))


def hansen_tile_fractions(
    treecover: np.ndarray,
    lossyear: np.ndarray,
    year_t1: int,
    year_t2: int,
    treecover_threshold: float = 30.0,
) -> tuple[float, float]:
    """Baseline forest fraction and GFW loss fraction inside one tile footprint."""
    forest = treecover >= treecover_threshold
    baseline = forest & ((lossyear == 0) | (lossyear > (year_t1 - 2000)))
    loss = forest & (lossyear > (year_t1 - 2000)) & (lossyear <= (year_t2 - 2000))
    if treecover.size == 0:
        return 0.0, 0.0
    return float(np.mean(baseline)), float(np.mean(loss))


def _quadrant(dl_flag: int, gfw_flag: int) -> str:
    if dl_flag and gfw_flag:
        return "Q1"
    if not dl_flag and gfw_flag:
        return "Q2"
    if dl_flag and not gfw_flag:
        return "Q3"
    return "Q4"


def _tile_rows(
    coords: Sequence[tuple[int, int]],
    probs_t1: np.ndarray,
    probs_t2: np.ndarray,
    treecover: np.ndarray,
    lossyear: np.ndarray,
    offset: tuple[int, int],
    year_t1: int,
    year_t2: int,
    patch_size: int,
    conf_threshold: float,
    gfw_loss_threshold: float,
    plane_ha: float,
    transform=None,
) -> list[dict[str, object]]:
    """Build the per-tile gap table rows for one block of predictions.

    ``treecover``/``lossyear`` are the aligned Hansen arrays for this block, and
    ``offset`` is the block's (row, col) origin inside the full scene.
    """
    rule = deforestation_rule(probs_t1, probs_t2, conf_threshold)
    ci_t1, ci_t2 = rule["class_t1"], rule["class_t2"]
    conf_t1, conf_t2 = probs_t1.max(axis=1), probs_t2.max(axis=1)
    row_off, col_off = offset

    rows: list[dict[str, object]] = []
    for idx, (r, c) in enumerate(coords):
        rr, cc = r - row_off, c - col_off
        base_frac, loss_frac = hansen_tile_fractions(
            treecover[rr : rr + patch_size, cc : cc + patch_size],
            lossyear[rr : rr + patch_size, cc : cc + patch_size],
            year_t1,
            year_t2,
        )
        gfw_flag = int(loss_frac >= gfw_loss_threshold)
        dl_flag = int(rule["deforestation"][idx])
        row: dict[str, object] = {
            "row": int(r),
            "col": int(c),
            "class_T1": EUROSAT_CLASSES[int(ci_t1[idx])],
            "conf_T1": float(conf_t1[idx]),
            "forest_prob_T1": float(probs_t1[idx, FOREST_IDX]),
            "class_T2": EUROSAT_CLASSES[int(ci_t2[idx])],
            "conf_T2": float(conf_t2[idx]),
            "dl_deforestation": dl_flag,
            "dl_defor_score": float(rule["change_score"][idx]),
            "change_category": str(rule["category"][idx]),
            "gfw_baseline_forest_frac": base_frac,
            "gfw_loss_frac": loss_frac,
            "gfw_deforestation": gfw_flag,
            "gap_quadrant": _quadrant(dl_flag, gfw_flag),
            "area_hectares": plane_ha,
        }
        if transform is not None:
            row["utm_x"], row["utm_y"] = patch_center_xy(transform, r, c, patch_size)
        rows.append(row)
    return rows


def run_bi_temporal_inference(
    model,
    t1_rgb_uint8: np.ndarray,
    t2_rgb_uint8: np.ndarray,
    hansen_treecover: np.ndarray,
    hansen_lossyear: np.ndarray,
    year_t1: int = 2017,
    year_t2: int = 2024,
    patch_size: int = 64,
    stride: int = 64,
    conf_threshold: float = 0.70,
    gfw_loss_threshold: float = 0.20,
    device: str = "cpu",
    batch_size: int = DEFAULT_BATCH_SIZE,
    transform=None,
    max_tiles: int | None = None,
    out_size: int = 224,
    temperature: float | None = None,
) -> pd.DataFrame:
    """Classify every valid tile and return the tile-level gap analysis table.

    In-memory variant: the caller already holds the (small) aligned arrays.
    """

    if t1_rgb_uint8.shape != t2_rgb_uint8.shape:
        raise ValueError("T1 and T2 rasters must have identical dimensions")
    height, width = t1_rgb_uint8.shape[:2]
    coords = filter_valid_tiles(t1_rgb_uint8, patch_grid(height, width, patch_size, stride), patch_size)
    if max_tiles is not None:
        coords = coords[:max_tiles]
    if not coords:
        raise ValueError("No valid tiles found in the AOI")

    # Predict in chunks so a large AOI never holds two full patch stacks at once.
    rows: list[dict[str, object]] = []
    plane_ha = tile_area_hectares(patch_size)
    chunk_size = max(int(batch_size), 1) * 4
    for chunk in batched(coords, chunk_size):
        probs_t1 = predict_probabilities(
            model, prepare_patches(t1_rgb_uint8, chunk, patch_size, out_size), device,
            batch_size, temperature,
        )
        probs_t2 = predict_probabilities(
            model, prepare_patches(t2_rgb_uint8, chunk, patch_size, out_size), device,
            batch_size, temperature,
        )
        rows.extend(
            _tile_rows(
                chunk, probs_t1, probs_t2, hansen_treecover, hansen_lossyear, (0, 0),
                year_t1, year_t2, patch_size, conf_threshold, gfw_loss_threshold,
                plane_ha, transform,
            )
        )
        gc.collect()

    return pd.DataFrame(rows)


def run_from_files(
    checkpoint: str,
    t1_tif: str,
    t2_tif: str,
    hansen_tif: str,
    config,
    device: str = "cpu",
    out_csv: str | None = None,
    batch_size: int | None = None,
    max_tiles: int | None = None,
    block_rows: int | None = None,
    out_size: int = 224,
    temperature: float | None = None,
) -> pd.DataFrame:
    """Streaming entry point: read windows, align Hansen per block, infer, write CSV."""
    import rasterio
    from rasterio.windows import Window

    from src.models.resnet50 import load_checkpoint

    model = load_checkpoint(checkpoint, device=device)
    geo = config.geospatial
    inference_cfg = geo.inference
    patch = int(inference_cfg.patch_size)
    stride = int(inference_cfg.stride)
    conf_threshold = float(inference_cfg.conf_threshold)
    gfw_threshold = float(geo.hansen.loss_fraction_threshold)
    year_t1, year_t2 = int(geo.years.t1), int(geo.years.t2)
    batch = int(batch_size or inference_cfg.get("batch_size", DEFAULT_BATCH_SIZE))
    block = int(block_rows or inference_cfg.get("block_rows", DEFAULT_BLOCK_ROWS))
    plane_ha = tile_area_hectares(patch)
    rows: list[dict[str, object]] = []

    with rasterio.open(t1_tif) as s1, rasterio.open(t2_tif) as s2, rasterio.open(hansen_tif) as sh:
        if (s1.height, s1.width) != (s2.height, s2.width):
            raise ValueError("T1 and T2 rasters must be co-registered to the same grid")
        if s1.crs != s2.crs:
            raise ValueError("T1 and T2 rasters must share a CRS")
        height, width = s1.height, s1.width
        num_bands = min(3, s1.count, s2.count)
        # RGB input keeps one shared scale so the colours stay intact.
        common_scale = num_bands == 3
        t1_lo, t1_hi = scene_band_bounds(
            t1_tif, tuple(range(1, num_bands + 1)), common_scale=common_scale
        )

        t2_lo, t2_hi = scene_band_bounds(
            t2_tif, tuple(range(1, num_bands + 1)), common_scale=common_scale
        )

        coords = patch_grid(height, width, patch, stride)
        if max_tiles is not None:
            coords = coords[:max_tiles]
        if not coords:
            raise ValueError("No valid tiles found in the AOI")

        # 30 m Hansen layers are small: read once, then reproject per block.
        treecover_full = sh.read(1)
        lossyear_full = sh.read(2)
        log.info("Streaming %d candidate tiles in blocks of %d rows", len(coords), block)

        for start in range(0, height, block):
            band_coords = [c for c in coords if start <= c[0] < start + block]
            if not band_coords:
                continue
            stop = min(start + block + patch, height)
            block_h = stop - start
            block_transform = rasterio.windows.transform(
                Window(0, start, width, block_h), s1.transform
            )
            tc = align_array(
                treecover_full, sh.transform, sh.crs, block_transform, s1.crs, (block_h, width)
            )
            ly = align_array(
                lossyear_full, sh.transform, sh.crs, block_transform, s1.crs, (block_h, width)
            )

            for chunk in batched(band_coords, batch):
                windows = [Window(c, r, patch, patch) for (r, c) in chunk]
                t1_tiles = np.stack(
                    [np.transpose(s1.read(tuple(range(1, num_bands + 1)), window=w), (1, 2, 0))
                     for w in windows]
                )
                t2_tiles = np.stack(
                    [np.transpose(s2.read(tuple(range(1, num_bands + 1)), window=w), (1, 2, 0))
                     for w in windows]
                )
                t1_rgb = stretch_uint8(t1_tiles, t1_lo, t1_hi)
                t2_rgb = stretch_uint8(match_bounds(t2_tiles, t2_lo, t2_hi, t1_lo, t1_hi), t1_lo, t1_hi)

                probs_t1 = predict_probabilities(
                    model, normalize_tiles(t1_rgb, out_size), device, batch, temperature
                )
                probs_t2 = predict_probabilities(
                    model, normalize_tiles(t2_rgb, out_size), device, batch, temperature
                )
                rows.extend(
                    _tile_rows(
                        chunk, probs_t1, probs_t2, tc, ly, (start, 0),
                        year_t1, year_t2, patch, conf_threshold, gfw_threshold,
                        plane_ha, s1.transform,
                    )
                )
                del t1_tiles, t2_tiles, t1_rgb, t2_rgb

            del tc, ly
            gc.collect()
            log.info("  rows: %d / %d", len(rows), len(coords))

    df = pd.DataFrame(rows)
    if out_csv:
        Path(out_csv).parent.mkdir(parents=True, exist_ok=True)
        df.to_csv(out_csv, index=False)
        log.info("Wrote %d tiles to %s", len(df), out_csv)
    return df
