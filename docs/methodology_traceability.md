# Methodology -> code traceability

Each section of `comprehensive-deforestation-detection-ml-research-methodology.md`
maps to one module and at least one test.

| Methodology section | Implementation | Tests |
| --- | --- | --- |
| 3.2 Class taxonomy (10 classes) | `src/data/split.py` (`EUROSAT_CLASSES`) | `tests/test_splits.py`, `tests/test_transitions.py` |
| 3.4 ImageNet normalization rationale | `src/data/transforms.py` | `tests/test_transforms.py` |
| 4.1 Deterministic seeding | `src/utils/seed.py` | `tests/test_config.py` |
| 4.3 Project structure / config | `src/config.py`, `configs/experiment_config.yaml` | `tests/test_config.py` |
| 5.1 Two-stage stratified 80/10/10 split | `src/data/split.py` | `tests/test_splits.py` |
| 5.2 224x224 bicubic resize rationale | `src/data/transforms.py`, `src/data/dataset.py` | `tests/test_transforms.py`, `tests/test_dataset.py` |
| 5.3 D4 + photometric augmentation | `src/data/transforms.py` (`apply_dihedral`, `DihedralD4`) | `tests/test_transforms.py` (group closure, involutions) |
| 6.4 Regularized head | `src/models/resnet50.py` | `tests/test_model.py` |
| 7.1 Two-phase, differential LRs | `src/models/resnet50.py`, `src/training/train.py` | `tests/test_model.py`, `tests/test_training_smoke.py` |
| 7.2 Label-smoothed CE (eps=0.1) | `src/training/losses.py` | `tests/test_losses.py` (equals PyTorch) |
| 7.3 AdamW + cosine annealing | `src/training/train.py` | `tests/test_training_smoke.py` |
| 8.1 AMP + gradient clipping | `src/training/engine.py` | `tests/test_training_smoke.py` |
| 8.2 Macro-F1 checkpointing, early stop | `src/training/train.py`, `src/training/engine.py` | `tests/test_training_smoke.py` |
| 9.1 OA, per-class P/R/F1, kappa | `src/evaluation/metrics.py` | `tests/test_metrics.py` (vs scikit-learn) |
| 9.2 ECE + temperature scaling | `src/evaluation/calibration.py` | `tests/test_calibration.py` |
| 9.3 Grad-CAM on `layer4[-1].conv3` | `src/models/gradcam.py` | `tests/test_model.py` |
| 10.1 AOI definition | `configs/experiment_config.yaml` | `tests/test_gee_plan.py` |
| 10.2 Cloud-free dry-season composites | `src/geospatial/gee.py` | `tests/test_gee_plan.py` |
| 10.3 Percentile stretch / matching | `src/geospatial/radiometry.py` | `tests/test_radiometry.py` |
| 11.1 Sliding window, stitching | `src/geospatial/tiling.py` | `tests/test_tiling.py` |
| 11.2 10x10 transition matrix | `src/geospatial/transitions.py` | `tests/test_transitions.py` |
| 11.3 Deforestation rule + score | `src/geospatial/transitions.py` | `tests/test_transitions.py` |
| 12.2 Hansen tile aggregation | `src/analysis/hansen.py`, `src/geospatial/inference.py` | `tests/test_hansen.py`, `tests/test_inference.py` |
| 12.3 Q1-Q4 taxonomy | `src/analysis/gap_taxonomy.py` | `tests/test_gap_taxonomy.py` |
| 12.4 IoU / Dice / ODR / CDR | `src/analysis/gap_taxonomy.py` | `tests/test_gap_taxonomy.py` |
| 13.1 McNemar | `src/analysis/statistics.py` | `tests/test_statistics.py` |
| 13.2 Bootstrap CI + Moran's I | `src/analysis/statistics.py` | `tests/test_statistics.py` (vs esda) |
| 17 ECC harness | `CLAUDE.md`, `.claude/` | `scripts/verify.sh` |

## Known deviations from the document

1. **Augmentations use torchvision + PIL, not Albumentations/OpenCV.** The document's
   snippet depends on `albumentations` and `cv2`; this implementation keeps the same
   D4 group and photometric policy with the image stack the project already needs
   (torchvision), so there is one less native dependency to break. The D4 transforms
   are implemented as exact NumPy permutations and unit-tested for group closure.
2. **`ee.Join` for cloud probability** is used to attach `s2cloudless` probabilities
   before the median reduction, so the mask is applied per scene rather than per composite.
3. **Optional dependencies** (`torch`, `rasterio`, `earthengine-api`, `matplotlib`) are
   imported inside the functions that need them. The pure math and statistics run without them.
