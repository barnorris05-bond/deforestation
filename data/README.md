# Data directory

Nothing in this folder is committed except these placeholders. Expected layout:

```text
data/
├── raw/EuroSAT_RGB/            # 10 class folders of 64x64 JPEG patches
│   ├── AnnualCrop/  Forest/  HerbaceousVegetation/  Highway/  Industrial/
│   └── Pasture/  PermanentCrop/  Residential/  River/  SeaLake/
├── splits/
│   ├── train.csv               # written by scripts/prepare_data.py (80%)
│   ├── val.csv                 # 10%, used for tuning + temperature fitting
│   └── test.csv                # 10%, read-only until the model is locked
├── sentinel2_aoi/
│   ├── rondonia_2017_T1.tif    # 10 m, EPSG:32720, bands B4/B3/B2
│   └── rondonia_2023_T2.tif    # same grid as T1
├── gfw_benchmarks/
│   └── hansen_treecover_loss.tif   # band 1 treecover2000, band 2 lossyear
├── synthetic/                  # offline fixtures from scripts/make_synthetic_data.py
└── splits_synthetic/           # manifests for the synthetic fixtures
```

Rules:

- T1 and T2 must share CRS, transform and shape. Check with
  `python -c "from src.geospatial.inference import read_raster; ..."` before inference.
- `lossyear` codes: 1..24 = 2001..2024, 0 = no loss.
- EuroSAT: https://doi.org/10.5281/zenodo.7711810 (or `torchvision.datasets.EuroSAT`).
- Hansen GFC: exported from Earth Engine `UMD/hansen/global_forest_change_2024_v1_12`
  by `scripts/gee_export.py`.
