"""Create a tiny offline dataset so every stage can be executed without downloads.

Writes:
    data/synthetic/EuroSAT_RGB/<Class>/*.jpg            (12 patches per class)
    data/synthetic/Sentinel2/rondonia_t1.tif             (192x192, EPSG:32720)
    data/synthetic/Sentinel2/rondonia_t2.tif
    data/synthetic/Hansen/hansen_gfw.tif                 (30 m, treecover + lossyear)

Usage:
    python scripts/make_synthetic_data.py --out data/synthetic
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from src.data.split import EUROSAT_CLASSES  # noqa: E402

IMAGES_PER_CLASS = 12


def make_eurosat(root: Path, seed: int = 42) -> Path:
    rng = np.random.default_rng(seed)
    for label, name in enumerate(EUROSAT_CLASSES):
        class_dir = root / "EuroSAT_RGB" / name
        class_dir.mkdir(parents=True, exist_ok=True)
        base = np.array([45 + 18 * label, 95 + 11 * (label % 5), 65 + 14 * (label % 3)], dtype=float)
        for idx in range(IMAGES_PER_CLASS):
            image = np.clip(base + rng.normal(0, 14, (64, 64, 3)), 0, 255).astype(np.uint8)
            if label % 2 == 0:
                image[::7, :, :] = np.clip(image[::7, :, :] + 30, 0, 255)
            Image.fromarray(image).save(class_dir / f"{name}_{idx:04d}.jpg", quality=92)
    return root / "EuroSAT_RGB"


def make_rasters(root: Path, seed: int = 42, size: int = 192) -> None:
    import rasterio
    from rasterio.transform import from_origin

    rng = np.random.default_rng(seed)
    transform = from_origin(300000.0, 8850000.0, 10.0, 10.0)
    forest, clearing = np.array([620, 780, 520]), np.array([1900, 1500, 1200])
    for tag, gain in (("t1", 1.0), ("t2", 1.12)):
        image = np.zeros((3, size, size), dtype=np.uint16)
        for band in range(3):
            base = np.where(rng.random((size, size)) > 0.35, forest[band], clearing[band])
            image[band] = np.clip(base * gain + rng.normal(0, 60, (size, size)), 1, 10000).astype(np.uint16)
        path = root / "Sentinel2" / f"rondonia_{tag}.tif"
        path.parent.mkdir(parents=True, exist_ok=True)
        with rasterio.open(path, "w", driver="GTiff", height=size, width=size, count=3,
                           dtype="uint16", crs="EPSG:32720", transform=transform) as dst:
            dst.write(image)

    h = w = size // 3
    treecover = np.where(rng.random((h, w)) > 0.2, rng.integers(45, 95, (h, w)), 0).astype(np.uint8)
    lossyear = np.zeros((h, w), dtype=np.uint8)
    lossyear[5:20, 5:20] = 19  # 2019 loss, inside the 2017-2024 window
    path = root / "Hansen" / "hansen_gfw.tif"
    path.parent.mkdir(parents=True, exist_ok=True)
    with rasterio.open(path, "w", driver="GTiff", height=h, width=w, count=2, dtype="uint8",
                       crs="EPSG:32720", transform=from_origin(300000.0, 8850000.0, 30.0, 30.0)) as dst:
        dst.write(treecover, 1)
        dst.write(lossyear, 2)


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate synthetic offline test data")
    parser.add_argument("--out", default="data/synthetic")
    args = parser.parse_args()
    root = Path(args.out)
    eurosat = make_eurosat(root)
    make_rasters(root)
    print(f"EuroSAT patches: {eurosat}")
    print(f"Sentinel-2 pair : {root / 'Sentinel2'}")
    print(f"Hansen benchmark: {root / 'Hansen' / 'hansen_gfw.tif'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
