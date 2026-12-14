"""TDD gate: end-to-end bi-temporal inference and gap report on synthetic GeoTIFFs."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

pytest.importorskip("torch")

from src.analysis.gap_analysis import run_gap_analysis  # noqa: E402
from src.analysis.gap_taxonomy import classify_quadrants  # noqa: E402
from src.config import load_config  # noqa: E402
from src.geospatial.inference import (  # noqa: E402
    align_raster,
    hansen_tile_fractions,
    prepare_patches,
    read_raster,
    run_bi_temporal_inference,
    scene_band_bounds,
)
from src.geospatial.radiometry import reflectance_to_uint8, stretch_uint8  # noqa: E402
from src.geospatial.tiling import patch_grid  # noqa: E402


def test_align_raster_reprojects_hansen(sentinel_pair):
    t1 = read_raster(sentinel_pair["t1"])
    h, w = t1["array"].shape[:2]
    aligned = align_raster(sentinel_pair["hansen"], t1["transform"], t1["crs"], (h, w), band=1)
    assert aligned.shape == (h, w)
    assert aligned.max() > 0
    assert set(np.unique(aligned)) <= {0, 1} or aligned.dtype.kind == "f"


def test_prepare_patches_normalization(sentinel_pair):
    t1 = read_raster(sentinel_pair["t1"])
    rgb = reflectance_to_uint8(t1["array"], t1["array"])[0]
    coords = patch_grid(rgb.shape[0], rgb.shape[1], 64, 64)
    patches = prepare_patches(rgb, coords, 64, 224)
    assert patches.shape == (len(coords), 3, 224, 224)
    assert np.isfinite(patches).all()
    assert patches.min() > -3.0 and patches.max() < 4.0


def test_hansen_tile_fractions_window():
    treecover = np.full((64, 64), 70, dtype=np.float32)
    lossyear = np.zeros((64, 64), dtype=np.float32)
    lossyear[:32, :] = 19
    baseline, loss = hansen_tile_fractions(treecover, lossyear, 2017, 2024)
    assert baseline == pytest.approx(1.0)
    assert loss == pytest.approx(0.5)


def test_scene_band_bounds_common_scale_uses_one_span(sentinel_pair):
    """RGB input uses one shared P2-P98 span so the colours stay intact."""
    lo, hi = scene_band_bounds(sentinel_pair["t1"], common_scale=True)
    assert lo.shape == (1,) and hi.shape == (1,)
    assert hi[0] > lo[0]


def test_stretch_uint8_shared_span_is_linear():
    image = np.array([[[100.0, 200.0, 300.0]]], dtype=np.float32)
    out = stretch_uint8(image, np.array([0.0]), np.array([1000.0]))
    assert out[0, 0, 0] == 26  # 100/1000*255 rounds to 26
    assert out[0, 0, 1] == 51  # 200/1000*255 = 51
    assert out[0, 0, 2] == 76  # 300/1000*255 = 76.5, numpy rounds to 76


@pytest.mark.slow
def test_bi_temporal_inference_columns(sentinel_pair, tiny_model):
    t1 = read_raster(sentinel_pair["t1"])["array"]
    t2 = read_raster(sentinel_pair["t2"])["array"]
    t1_rgb, t2_rgb = reflectance_to_uint8(t1, t2)
    h, w = t1_rgb.shape[:2]

    treecover = align_raster(sentinel_pair["hansen"], read_raster(sentinel_pair["t1"])["transform"],
                             read_raster(sentinel_pair["t1"])["crs"], (h, w), band=1)
    lossyear = align_raster(sentinel_pair["hansen"], read_raster(sentinel_pair["t1"])["transform"],
                            read_raster(sentinel_pair["t1"])["crs"], (h, w), band=2)

    df = run_bi_temporal_inference(
        tiny_model, t1_rgb, t2_rgb, treecover, lossyear,
        year_t1=2017, year_t2=2024, patch_size=64, stride=64,
        conf_threshold=0.70, device="cpu", batch_size=4,
    )
    assert isinstance(df, pd.DataFrame)
    assert not df.empty
    expected = {
        "row", "col", "class_T1", "conf_T1", "class_T2", "conf_T2",
        "dl_deforestation", "dl_defor_score", "gfw_loss_frac", "gfw_deforestation",
        "gap_quadrant", "area_hectares", "change_category",
    }
    assert expected <= set(df.columns)
    assert df["area_hectares"].iloc[0] == pytest.approx(40.96)
    assert df["conf_T1"].between(0.0, 1.0).all()
    assert set(df["gap_quadrant"]).issubset({"Q1", "Q2", "Q3", "Q4"})
    assert classify_quadrants(df["dl_deforestation"], df["gfw_deforestation"]).tolist() == df[
        "gap_quadrant"
    ].tolist()


@pytest.mark.slow
def test_gap_analysis_writes_artifacts(sentinel_pair, tiny_model, tmp_path):
    t1 = read_raster(sentinel_pair["t1"])
    t2 = read_raster(sentinel_pair["t2"])
    t1_rgb, t2_rgb = reflectance_to_uint8(t1["array"], t2["array"])
    h, w = t1_rgb.shape[:2]
    treecover = align_raster(sentinel_pair["hansen"], t1["transform"], t1["crs"], (h, w), band=1)
    lossyear = align_raster(sentinel_pair["hansen"], t1["transform"], t1["crs"], (h, w), band=2)

    df = run_bi_temporal_inference(
        tiny_model, t1_rgb, t2_rgb, treecover, lossyear,
        patch_size=64, stride=64, device="cpu", batch_size=4,
    )
    cfg = load_config()
    summary = run_gap_analysis(df, cfg, moran_permutations=19, n_boot=200, out_dir=tmp_path)

    assert "metrics" in summary and "mcnemar" in summary
    assert 0.0 <= summary["metrics"]["iou"] <= 1.0
    assert "morans_i" in summary
    for path in summary["artifacts"].values():
        assert (tmp_path / __import__("pathlib").Path(path).name).exists()
