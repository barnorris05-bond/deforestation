# Local execution on the Core Ultra 5 host

This page records the exact profile used to run the real EuroSAT stage on the
local machine, and why each setting exists.

Host: Windows 11, Intel Core Ultra 5 225H (Intel Arc 130T integrated GPU),
16 GB shared RAM, no NVIDIA GPU.

## Profile file

`configs/local_ultra5_config.yaml`

| Setting | Value | Reason |
| --- | --- | --- |
| `data.batch_size` | 32 | Peak activation memory well below 10 GB. |
| `data.num_workers` | 0 | No Windows "spawn" worker processes: no RAM duplication. |
| `data.image_size` | 128 | EuroSAT RGB is natively 64 px; 128 px is ~3x cheaper than 224 px per step. |
| `training.phase1.epochs` | 1 | Head warm-up with a frozen trunk. |
| `training.phase2.epochs` | 1 | Differential-LR fine-tune, whole curriculum preserved. |
| `training.amp` | false | The installed wheel is CPU-only; fp32 is used. |
| `evaluation.batch_size` | 32 | Same memory bound for the test pass. |
| `geospatial.inference.batch_size` | 32 | Tiles per forward pass. |
| `geospatial.inference.block_rows` | 1024 | Height of one streamed raster block. |
| output root | `outputs/real_eurosat` | Keeps the real run apart from the smoke run. |

## Device selection

`src.training.engine.resolve_device` checks, in order:

1. `torch.xpu.is_available()` and `torch.xpu.device_count() > 0` -> `xpu`
2. `torch.cuda.is_available()` -> `cuda`
3. `cpu`, with `torch.set_num_threads(8)`

A missing backend never raises: asking for `--device xpu` on a CPU-only build
logs a warning and continues on CPU. `src.utils.seed.seed_everything` also seeds
the XPU device when the build has one.

## Measured throughput (CPU fp32, 8 threads, batch 32)

ResNet50 forward + backward, measured with `torch 2.15.0+cpu` on this host:

| Input size | Train | Eval |
| --- | --- | --- |
| 128 px | 11.8 img/s (~30 min per 21,600-image epoch) | 42.9 img/s |
| 224 px | 4.2 img/s (~162 min per epoch) | 13.7 img/s |

So one full epoch of the 21,600-image train split costs about 30 minutes at
128 px. The 224 px schedule of the manuscript config (5 + 20 epochs) would need
about 68 hours on this machine, which is why the local profile shortens the
schedule and lowers the input size. The two-phase curriculum, the loss, the
augmentation policy and the checkpoint selection are unchanged.

## Memory policy

* `gc.collect()` runs after every epoch (`src/training/train.py`) and after each
  prediction batch (`src/geospatial/inference.py`).
* `src.geospatial.inference.run_from_files` never reads a whole Sentinel-2
  scene. It walks the AOI in blocks of `block_rows` rows, reads each tile with a
  rasterio `Window`, converts it to a 224 px model input, predicts in batches of
  32 tiles and frees the block before the next one.
* The 30 m Hansen layers (a few MB per degree) are read once and reprojected
  block by block onto the Sentinel-2 grid.
* Percentile stretch bounds come from a decimated 1024 px overview
  (`scene_band_bounds`), so no full-resolution statistics pass is needed.

## Commands

```bash
# 1. Data: 27,000 RGB patches -> stratified manifests
./.venv/Scripts/python.exe scripts/prepare_data.py --config configs/local_ultra5_config.yaml

# 2. Two-phase training
./.venv/Scripts/python.exe scripts/train.py --config configs/local_ultra5_config.yaml \
    2>&1 | tee outputs/train_local_ultra5.log

# 3. Test-set metrics, calibration and Grad-CAM
./.venv/Scripts/python.exe scripts/evaluate.py --config configs/local_ultra5_config.yaml \
    --split test --checkpoint outputs/real_eurosat/checkpoints/best_resnet50_eurosat.pt
```

## Live Google Earth Engine export

Not run: this host has no registered Google Cloud project, so there is no
project ID to pass to `--project`. The Earth Engine sign-in itself works.

1. Create and register a free noncommercial project at
   [console.cloud.google.com/earth-engine](https://console.cloud.google.com/earth-engine).
   Note the **Project ID** it shows (lowercase letters, digits and hyphens,
   e.g. `my-ee-project-123456`). This is not a `<...>` placeholder.
2. Export the three datasets (Sentinel-2 T1 2017, T2 2024, Hansen GFW):

   ```powershell
   .\.venv\Scripts\python.exe scripts/gee_export.py --project your-actual-project-id
   ```

3. Import the three GeoTIFFs into `data/sentinel2_aoi/` and
   `data/gfw_benchmarks/`, then run the gap analysis:

   ```powershell
   .\.venv\Scripts\python.exe scripts/gap_analysis.py --config configs/local_ultra5_config.yaml
   ```
   
   The script uses `best_resnet50_eurosat.pt` and
   `outputs/real_eurosat/calibration.json` (T = 0.5794).

`--dry-run` prints the plan and writes `outputs/real_eurosat/gee_plan.json`
without calling Earth Engine.

## Dataset source

`https://madm.dfki.de/files/sentinel/EuroSAT.zip` did not answer from this
network. The same 27,000-image RGB archive was taken from the official Zenodo
record of the dataset paper instead:

```bash
curl -L -o data/raw/EuroSAT.zip \
    https://zenodo.org/api/records/7711810/files/EuroSAT_RGB.zip/content
```

Both archives hold 27,000 JPEG patches in the same 10 class folders.
