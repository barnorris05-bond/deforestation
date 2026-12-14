---
name: eurosat-pipeline
description: Run or extend the EuroSAT ResNet50 two-phase training pipeline (splits, augmentations, training, calibration).
---

# EuroSAT ResNet50 pipeline

Use this skill when the task touches `src/data/`, `src/models/`, `src/training/` or
`src/evaluation/`.

## Procedure

1. Read `CLAUDE.md` invariants and `configs/experiment_config.yaml`.
2. If the data is absent, generate offline fixtures:
   `python scripts/make_synthetic_data.py --out data/synthetic`.
   Then build manifests with `--eurosat-root data/synthetic/EuroSAT_RGB`.
3. Changes to splits/transforms: write the pytest case first
   (`tests/test_splits.py`, `tests/test_transforms.py`).
4. Training changes: run `pytest tests/test_training_smoke.py -m slow` — it trains one
   epoch per phase on synthetic data and evaluates the checkpoint.
5. Evaluation changes: confirm ECE and temperature scaling tests still match
   `tests/test_calibration.py`, and that argmax accuracy is unchanged after scaling.

## Checks

- `pytest -m "not slow" -q` for fast gates.
- `pytest -m slow -q` for the curriculum + inference smoke run.
- Report accuracy/macro-F1 only from a real checkpoint and the held-out test split.
