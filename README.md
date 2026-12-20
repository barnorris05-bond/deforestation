> **Live Orbital Portal:** [https://deforestation-showcase.vercel.app](https://deforestation-showcase.vercel.app)

# Multi-temporal deforestation detection and GFW gap analysis (ResNet50 + Sentinel-2)

This repository implements the full methodology in
`comprehensive-deforestation-detection-ml-research-methodology.md`:

1. EuroSAT RGB ingestion and a stratified 80/10/10 split
2. ResNet50 two-phase transfer learning (frozen trunk warm-up, then differential-LR fine-tuning)
3. Calibration (ECE + temperature scaling), confusion matrix, Grad-CAM
4. Earth Engine cloud-free dry-season Sentinel-2 composites (T1/T2) and the Hansen/GFW benchmark
5. 640 m sliding-window bi-temporal inference and a 10x10 transition matrix
6. Four-quadrant gap taxonomy (Q1-Q4), McNemar test, bootstrap confidence intervals, Moran's I

The full traceability table (methodology section -> module -> test) is in
`docs/methodology_traceability.md`.

## Project layout

```text
configs/            experiment_config.yaml (full run), local_ultra5_config.yaml (16 GB CPU host),
                    smoke_config.yaml (offline verification)
data/               raw EuroSAT, split manifests, Sentinel-2 AOI, Hansen benchmark (git-ignored)
src/data/           taxonomy, stratified splits, D4 transforms, Dataset/DataLoader
src/models/         EuroSATResNet50 (custom head, phase controls, LR groups), Grad-CAM
src/training/       label-smoothed CE, epoch engine (AMP, clipping), two-phase curriculum
src/evaluation/     metrics, ECE/temperature scaling, tables (CSV/LaTeX), 300-DPI figures
src/geospatial/     radiometry, tiling, Earth Engine export, bi-temporal inference
src/analysis/       Hansen aggregation, gap taxonomy, McNemar, bootstrap, Moran's I
scripts/            thin CLIs + verify.sh + synthetic data generator
tests/              pytest gates for every formula, tensor contract and CRS alignment
notebooks/          read-only EDA
outputs/            checkpoints, figures, tables (git-ignored)
```

## 1. Environment

Python 3.10-3.12 is required (torch and rasterio wheels). On Windows, use Python 3.12:

```bash
py -3.12 -m venv .venv
./.venv/Scripts/python.exe -m pip install -r requirements.txt
./.venv/Scripts/python.exe -m pip install -e .
```

CPU-only torch is enough for the tests and the smoke run. For GPU training, install the
CUDA wheel of torch first (see the comment at the top of `requirements.txt`), then the rest.

All randomness is seeded from `configs/experiment_config.yaml` (`seed: 42`); the torch
determinism flags are set in `src/utils/seed.py`.

## 2. Data

### EuroSAT
Download `EuroSAT_RGB` (10 class folders of 64x64 JPEGs) and place it at
`data/raw/EuroSAT_RGB/`. Get it from the official Zenodo record of Helber et al. (2019)
or via `torchvision.datasets.EuroSAT(download=True)`.

### Offline fixtures (no download)
```bash
python scripts/make_synthetic_data.py --out data/synthetic
```
This writes 120 synthetic EuroSAT-shaped patches, a co-registered 10 m T1/T2 GeoTIFF pair
(EPSG:32720) and a 30 m Hansen raster with `treecover2000` + `lossyear`.

### Splits

```bash
# Real EuroSAT
python scripts/prepare_data.py --config configs/experiment_config.yaml

# Synthetic fixtures
python scripts/prepare_data.py --eurosat-root data/synthetic/EuroSAT_RGB --output-dir data/splits_synthetic
```
Writes `train.csv` (80%), `val.csv` (10%), `test.csv` (10%) with zero file overlap.
`test.csv` is read-only until the model is locked.

## 3. Training

```bash
# Real run (ImageNet weights, 5 warm-up + 20 fine-tune epochs)
python scripts/train.py --config configs/experiment_config.yaml --device cuda

# Offline verification run (no pretrained download, ~1 minute on CPU)
python scripts/train.py --config configs/smoke_config.yaml --no-pretrained

# Override epoch counts
python scripts/train.py --phase1-epochs 3 --phase2-epochs 10
```

Phase 1 freezes `conv1..layer4` and keeps BatchNorm in eval mode while the head warms up at
`1e-3`. Phase 2 unfreezes everything with differential learning rates
(`1e-5` early / `1e-4` late / `3e-4` head), cosine annealing, AMP on CUDA, gradient clipping
at 1.0, macro-F1 checkpointing and early stopping on validation loss.

Outputs: `outputs/checkpoints/best_resnet50_eurosat.pt`, `outputs/checkpoints/training_history.json`.

## 4. Evaluation, calibration, Grad-CAM

```bash
python scripts/evaluate.py --config configs/experiment_config.yaml --split test
```

Writes `outputs/tables/table1_per_class_test.csv`, `.tex`, `calibration_test.json`,
`evaluation_test.json`, `outputs/figures/confusion_matrix_test.png` and
`outputs/figures/gradcam_grid_test.png` (300 DPI). ECE is measured over 15 bins;
temperature is fitted on the evaluation logits by minimizing NLL. Temperature scaling never
changes argmax, so accuracy is unchanged by construction.

## 5. Earth Engine export (T1 / T2 / Hansen)

### Credentials and API keys
1. Create a Google Cloud project and enable the **Earth Engine API**.
2. Register the project for Earth Engine (non-commercial research use).
3. Authenticate once on this machine:
   ```bash
   earthengine authenticate
   ```
   This stores an OAuth token outside the repository. No JSON key belongs in this project.
4. Pass your project id at runtime: `--project your-gee-project-id`.

```bash
# Check the request plan without any credentials
python scripts/gee_export.py --dry-run

# Start the Drive export tasks
python scripts/gee_export.py --project your-gee-project-id --plan-out outputs/gee_plan.json
```

The plan fixes: `COPERNICUS/S2_SR_HARMONIZED`, the same July 1 - September 30 window in both
years, `CLOUDY_PIXEL_PERCENTAGE < 25`, SCL + `s2cloudless` masking at 20%, a per-pixel median
composite, `EPSG:32720` at 10 m, and Hansen `treecover2000` + `lossyear` at 30 m.
Move the downloaded files to:

```text
data/sentinel2_aoi/rondonia_2017_T1.tif
data/sentinel2_aoi/rondonia_2023_T2.tif   (or the year set in the config)
data/gfw_benchmarks/hansen_treecover_loss.tif
```

## 6. Bi-temporal inference and gap analysis

```bash
# Inference + gap analysis in one call
python scripts/gap_analysis.py \
  --t1 data/sentinel2_aoi/rondonia_2017_T1.tif \
  --t2 data/sentinel2_aoi/rondonia_2023_T2.tif \
  --hansen data/gfw_benchmarks/hansen_treecover_loss.tif \
  --checkpoint outputs/checkpoints/best_resnet50_eurosat.pt \
  --device cuda

# Or analyse an existing tile CSV
python scripts/gap_analysis.py --tiles outputs/tables/gap_tiles.csv

# Offline smoke run
python scripts/gap_analysis.py --config configs/smoke_config.yaml \
  --t1 data/synthetic/Sentinel2/rondonia_t1.tif \
  --t2 data/synthetic/Sentinel2/rondonia_t2.tif \
  --hansen data/synthetic/Hansen/hansen_gfw.tif \
  --checkpoint outputs/smoke/checkpoints/best_resnet50_eurosat.pt
```

Per 640 m tile it stores both classes and confidences, the deforestation decision
(`Forest at T1` with `p >= 0.70` and an anthropogenic class at T2 with `p >= 0.70`), the
continuous change score, the Hansen baseline/loss fractions, the class at T2 (driver
attribution) and the gap quadrant.

Outputs in `outputs/tables/`: `gap_tiles.csv`, `gap_summary.json`, `gap_table.tex`
(IoU, Dice, ODR, CDR, Q1-Q4 counts, McNemar chi-square/p, bootstrap area CI, Moran's I).

Transition matrix:

```python
from src.geospatial.transitions import transition_matrix, area_matrix
matrix = area_matrix(transition_matrix(t1_classes, t2_classes))  # hectares
```

## 7. Verification

```bash
python -m pytest -m "not slow" -q   # fast gates (math, tensors, CRS, statistics)
python -m pytest -m slow -q         # training + inference end to end (CPU, under a minute here)
python -m pytest -q                 # everything (170 tests)
./scripts/verify.sh --slow          # ruff + mypy + both test tiers
```

The fast suite cross-checks accuracy/kappa/macro-F1 against scikit-learn, the smoothed loss
against PyTorch, and Moran's I against `esda`/`libpysal`. It also verifies D4 group closure,
tensor contracts, CRS/transform alignment and the Hansen loss-window semantics on synthetic
GeoTIFFs.

## 8. Agent harness (Everything Claude Code)

The project follows the ECC conventions: `CLAUDE.md` holds the project memory and invariants,
`.claude/rules/` the coding, TDD, geospatial, training and security rules,
`.claude/skills/` the runnable workflows, `.claude/commands/` the `/tdd` and `/verify`
orchestrators, and `.claude/settings.json` the hooks (lint on write, guard on the test manifest).

To pull in the upstream agent definitions:

```bash
git clone https://github.com/affaan-m/everything-claude-code.git ~/.ecc
cp -r ~/.ecc/agents ~/.ecc/skills ~/.ecc/commands ~/.ecc/hooks ./.claude/   # Claude Code
cp -r ~/.ecc/cursor/* ./.cursor/                                            # Cursor
```

Recommended loop per milestone: `planner`/`architect` -> `/tdd` -> `code-reviewer` ->
`security-reviewer` (credential scan) -> `verify.sh` -> `doc-updater` for tables and figures.

## 9. Methodological limits to state in the manuscript

- EuroSAT is temperate Europe; tropical lowland forest is an out-of-distribution domain.
  Percentile matching, D4 augmentation and `tau = 0.70` confidence filtering are mitigations,
  not a cure. Local labelled chips would be the next step.
- RGB only: red-edge, NIR and SWIR are omitted, so burn scars and moisture stress are harder.
- A 640 m tile can hide small clearings (Q2 omission gap). Use `stride: 32` for 50% overlap.
- Temperature scaling is fitted on the evaluation logits; for a held-out claim, fit on `val`.

## 10. Results

### EuroSAT RGB test split (real data, `configs/local_ultra5_config.yaml`)

Trained on 21,600 images (128 px, batch 32, 1 + 1 epochs, CPU), evaluated on the 2,700-image
test split:

| Metric | Value |
| --- | --- |
| Overall accuracy | 0.9752 |
| Macro-F1 | 0.9743 |
| Cohen's kappa | 0.9724 |
| ECE before calibration | 0.0961 |
| ECE after calibration | 0.0055 |
| Fitted temperature | 0.5794 |

Per-class precision/recall/F1, the 300-DPI confusion matrix, the Grad-CAM grid and
`calibration.json` are in `outputs/real_eurosat/eval/`. The schedule, throughput and memory
settings of this run are recorded in `docs/local_execution.md`.

### GFW gap analysis

Not run yet: it needs the Sentinel-2 T1/T2 and Hansen GeoTIFFs from Earth Engine, which require
your Google Cloud project. See section 5 for the export and section 6 for the inference command.
For the record, the local host has no Earth Engine credentials, so only the export plan
(`--dry-run`) and a synthetic-AOI dry run of the inference path were executed.

---

## 11. CANOPY // GFW Web Showcase, FastAPI Backend & Role Portal (`showcase/` & `backend/`)

### Frontend & Backend Setup

```bash
# Terminal 1 — FastAPI backend (optional when running Next.js standalone artifact routes)
./.venv/Scripts/python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000

# Terminal 2 — Next.js 14 showcase & portal
cd showcase
npm install
npm run dev
```

### Environment Variables (`showcase/.env.example`)

- `NEXT_PUBLIC_API_URL`: Optional FastAPI base URL (leave blank to serve precomputed artifacts + fallback routes via Next.js `/api/*` routes).
- `GEE_PROJECT_ID`: Optional Google Earth Engine Cloud Project ID for live GEE export scripts.
- `ALLOWED_ORIGINS`: Comma-separated CORS origins for FastAPI (`http://localhost:3000,http://127.0.0.1:3000`).

### API Contracts

- `GET /api/health` — Returns runtime mode (`onnx`, `pytorch`, `artifacts_only`, or `vercel_standalone_artifacts`), calibration temperature (`0.5794`), and artifact timestamps.
- `GET /api/v1/metrics` — Returns EuroSAT test evaluation metrics (`metrics_summary.json`), 10×10 confusion matrix, and calibration figures.
- `GET /api/v1/gap-analysis?quadrant=Q1|Q2|Q3|Q4` — Returns Q1–Q4 summary counts, McNemar test, Moran's I, 10×10 transition matrix, and sample GeoJSON (`quadrants_sample.geojson`).
- `POST /api/v1/predict` (Next.js proxy) / `POST /api/v1/predict/patch` & `POST /api/v1/predict/bitemporal` (FastAPI) — Accepts `multipart/form-data` (`file` or `t1_file` + `t2_file`).

### Role & Permission Model (`showcase/src/lib/permissions.ts`)

1. **Forest Command (`/portal/command`)** — `view_dashboards`, `view_research_metrics`, `update_alert_status`, `access_admin_controls`.
2. **Remote Sensing Analyst (`/portal/analyst`)** — `view_dashboards`, `view_research_metrics`, `run_predictions`, `update_alert_status`.
3. **Field Conservation Officer (`/portal/ranger`)** — `view_dashboards`, `create_observations`, `verify_alerts`, `update_alert_status`.
4. **ML & Calibration Auditor (`/portal/auditor`)** — `view_dashboards`, `view_research_metrics`, `view_audit_data`, `export_reports`.

### Known Limitations

- **Demonstration Authentication & RBAC:** `/login` and `PortalShell` use browser `localStorage` (`canopy_portal_session`) for demonstration role switching and client-side route enforcement. This is not production security or server-side authorization.
- **Browser-Local Operational Persistence:** Dispatched alerts and field verification verdicts persist in browser `localStorage` (`canopy_portal_operational_v1`) only and do not write to a multi-user backend database.
- **Sample Geospatial Coverage:** `quadrants_sample.geojson` contains 225 sample tiles (15×15 grid) without per-tile NDVI delta or named sub-basin labels.
- **Calibration Curve Granularity:** `metrics_summary.json` provides aggregate ECE before (`0.0961`) and after (`0.0055`) at `T = 0.5794`, not per-bin reliability diagram coordinates.
- **Standalone Fallback Predictions:** When `NEXT_PUBLIC_API_URL` is unset, Next.js `/api/v1/predict` returns deterministic fallback payloads flagged `is_demo_fallback: true` rather than executing PyTorch/ONNX inference.
