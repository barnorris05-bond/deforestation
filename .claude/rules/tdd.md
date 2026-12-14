# Test-driven verification rules

- Every mathematical transformation needs a test that would fail if the formula changed:
  ECE, temperature scaling, label-smoothed CE, transition matrix, IoU/Dice/ODR/CDR,
  McNemar, bootstrap CI, Moran's I.
- Cross-check against an independent implementation where one exists:
  scikit-learn (accuracy, kappa, macro-F1, confusion matrix), PyTorch
  (`cross_entropy(label_smoothing=0.1)`), esda/libpysal (Moran's I).
- Tensor contracts are asserted, not assumed: `(B, 3, 224, 224)` float32, 10 logits,
  heatmap `(224, 224)` in [0, 1].
- Geospatial tests use synthetic GeoTIFFs written by `tests/conftest.py`; they assert
  CRS, transform, shape and Hansen loss-window semantics.
- Never weaken an assertion or delete a test to make the suite pass. Fix the cause.
- Mark heavy end-to-end runs with `@pytest.mark.slow`; the default gate is
  `pytest -m "not slow"`.
