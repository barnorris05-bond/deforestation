"""Shared fixtures: tiny EuroSAT tree, split manifests and synthetic Sentinel-2 rasters."""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from src.data.split import EUROSAT_CLASSES, build_stratified_splits  # noqa: E402

IMAGES_PER_CLASS = 12


@pytest.fixture(scope="session")
def eurosat_root(tmp_path_factory) -> Path:
    """A 10-class EuroSAT-shaped directory with textured 64x64 JPEG patches."""
    root = tmp_path_factory.mktemp("eurosat") / "EuroSAT_RGB"
    rng = np.random.default_rng(7)
    for label, class_name in enumerate(EUROSAT_CLASSES):
        class_dir = root / class_name
        class_dir.mkdir(parents=True)
        for idx in range(IMAGES_PER_CLASS):
            # Class-dependent base colour plus texture, so classes are separable.
            base = np.array(
                [40 + 20 * label, 90 + 12 * (label % 5), 60 + 15 * (label % 3)], dtype=np.float64
            )
            texture = rng.normal(0, 12, size=(64, 64, 3))
            image = np.clip(base + texture, 0, 255).astype(np.uint8)
            if label % 2 == 0:
                image[::8, :, :] = np.clip(image[::8, :, :] + 35, 0, 255)  # field rows
            Image.fromarray(image).save(class_dir / f"{class_name}_{idx:04d}.jpg", quality=92)
    return root


@pytest.fixture(scope="session")
def splits_dir(eurosat_root, tmp_path_factory) -> Path:
    out = tmp_path_factory.mktemp("splits")
    build_stratified_splits(eurosat_root, out, seed=42)
    return out


@pytest.fixture(scope="session")
def manifests(splits_dir) -> dict:
    import pandas as pd

    return {name: pd.read_csv(splits_dir / f"{name}.csv") for name in ("train", "val", "test")}


def _write_sentinel_geotiff(path: Path, shape=(192, 192), season=0, crs="EPSG:32720") -> None:
    """Write a 3-band uint16 GeoTIFF with a realistic dark-forest / bright-clearing layout."""
    import rasterio
    from rasterio.transform import from_origin

    rng = np.random.default_rng(11 + season)
    height, width = shape
    forest = np.array([620, 780, 520])
    cleared = np.array([1900, 1500, 1200])
    image = np.zeros((3, height, width), dtype=np.uint16)
    for band in range(3):
        image[band] = np.where(rng.random((height, width)) > 0.35, forest[band], cleared[band])
        image[band] = np.clip(image[band] + rng.normal(0, 60, (height, width)), 1, 9999).astype(np.uint16)
    if season == 1:
        image = np.clip(image.astype(np.float32) * 1.15, 1, 10000).astype(np.uint16)  # haze drift

    profile = {
        "driver": "GTiff",
        "height": height,
        "width": width,
        "count": 3,
        "dtype": "uint16",
        "crs": crs,
        "transform": from_origin(300000.0, 8850000.0, 10.0, 10.0),
    }
    with rasterio.open(path, "w", **profile) as dst:
        dst.write(image)


@pytest.fixture(scope="session")
def sentinel_pair(tmp_path_factory) -> dict:
    """Co-registered T1/T2 Sentinel-2 rasters plus a 30 m Hansen benchmark."""
    import rasterio
    from rasterio.transform import from_origin

    root = tmp_path_factory.mktemp("rasters")
    t1 = root / "t1.tif"
    t2 = root / "t2.tif"
    hansen = root / "hansen.tif"
    _write_sentinel_geotiff(t1, season=0)
    _write_sentinel_geotiff(t2, season=1)

    height, width = 64, 64  # 30 m grid covering the same 1920 m footprint
    rng = np.random.default_rng(3)
    treecover = np.where(rng.random((height, width)) > 0.25, rng.integers(40, 95, (height, width)), 0)
    lossyear = np.zeros((height, width), dtype=np.uint8)
    cleared = (slice(8, 24), slice(8, 24))
    lossyear[cleared] = 19  # 2019 is inside (2017, 2024]
    with rasterio.open(
        hansen, "w", driver="GTiff", height=height, width=width, count=2, dtype="uint8",
        crs="EPSG:32720", transform=from_origin(300000.0, 8850000.0, 30.0, 30.0),
    ) as dst:
        dst.write(treecover.astype(np.uint8), 1)
        dst.write(lossyear, 2)

    return {"t1": t1, "t2": t2, "hansen": hansen, "treecover": treecover, "lossyear": lossyear}


@pytest.fixture(scope="session")
def tiny_model():
    """Untrained ResNet50 (no ImageNet download, so tests run offline)."""
    from src.models.resnet50 import EuroSATResNet50

    return EuroSATResNet50(num_classes=10, pretrained=False)


@pytest.fixture(scope="session")
def probs_fixture():
    """Synthetic probability outputs for a 6x6 tile grid."""
    rng = np.random.default_rng(5)
    n = 36
    p1 = np.zeros((n, 10))
    p2 = np.zeros((n, 10))
    p1[:, 1] = rng.uniform(0.6, 0.95, n)  # Forest at T1
    p1[:, 0] = 1.0 - p1[:, 1]
    p2[:, 0] = rng.uniform(0.5, 0.95, n)  # AnnualCrop at T2
    p2[:, 1] = 1.0 - p2[:, 0]
    return p1, p2
