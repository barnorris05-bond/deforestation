# Project memory — Deforestation ResNet50 research pipeline

Read this file before changing code. It encodes the rules that keep the study
reproducible and the numbers in the manuscript honest.

## What this repository is

End-to-end research pipeline for the methodology in
`comprehensive-deforestation-detection-ml-research-methodology.md`:

1. EuroSAT RGB (10 classes, 64x64, 10 m GSD) -> stratified 80/10/10 manifests
2. ResNet50 two-phase transfer learning (frozen head warm-up, then differential LR fine-tuning)
3. Calibration (ECE, temperature scaling), confusion matrix, Grad-CAM
4. Earth Engine Sentinel-2 dry-season composites (T1/T2) + Hansen/GFW benchmark
5. 640 m sliding-window bi-temporal inference -> 10x10 transition matrix
6. Four-quadrant gap taxonomy (Q1-Q4), McNemar, bootstrap CI, Moran's I

## Commands

```bash
python scripts/make_synthetic_data.py            # offline fixtures
python scripts/prepare_data.py                   # stratified manifests
python scripts/train.py --config configs/experiment_config.yaml
python scripts/evaluate.py --split test
python scripts/gee_export.py --dry-run           # plan only, no credentials
python scripts/gap_analysis.py --tiles <tiles.csv>
python -m pytest -q                              # full suite
./scripts/verify.sh                              # lint + typecheck + tests
```

## Non-negotiable invariants

- `EUROSAT_CLASSES` order is the label contract (AnnualCrop=0 ... SeaLake=9).
  Never reorder it. Transition matrices, Grad-CAM targets and manuscript tables depend on it.
- `data/splits/test.csv` is read-only until the model is locked. Tune on `val` only.
- Every random source is seeded from `configs/experiment_config.yaml` (`seed: 42`)
  through `src.utils.seed.seed_everything`.
- Normalization is always ImageNet mean/std, because the backbone is ImageNet-pretrained.
  Do not switch to EuroSAT statistics without re-running the calibration analysis.
- Augmentation is limited to the D4 group plus narrow photometric jitter. No shear,
  no perspective warp, no aggressive crops (they break 640 m spatial context).
- Geospatial math uses 10 m GSD and UTM `EPSG:32720` for Rondonia; a 64 px tile is
  640 m and 40.96 ha. Keep these constants in one place (`src/geospatial/tiling.py`).
- There are no credentials in this repository. Earth Engine auth lives in the user's
  Google account, never in a committed JSON key.

## Architecture map

| Path | Responsibility |
| --- | --- |
| `src/data/` | taxonomy, stratified splits, D4 transforms, Dataset/DataLoader |
| `src/models/` | `EuroSATResNet50`, phase controls, LR groups, Grad-CAM |
| `src/training/` | LS-CE loss, epoch loops, early stopping, two-phase curriculum |
| `src/evaluation/` | metrics, ECE/temperature scaling, tables, figures |
| `src/geospatial/` | radiometry, tiling, GEE export, bi-temporal inference |
| `src/analysis/` | Hansen aggregation, Q1-Q4 taxonomy, McNemar, bootstrap, Moran's I |
| `configs/` | single YAML source of truth |
| `tests/` | TDD gate for every formula, tensor contract and CRS alignment |

## Working style (ECC harness)

- Plan -> write the failing test -> implement -> run the focused test -> run `verify.sh`.
- Pure math and statistics stay in NumPy/SciPy so they are testable without a GPU.
- Torch, rasterio, Earth Engine and matplotlib imports stay inside functions where a
  missing optional dependency would otherwise break the math-only test suite.
- Report what was actually executed. A passing build is not proof of a passing experiment.
