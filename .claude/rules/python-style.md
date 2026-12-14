# Python style rules

- Target Python 3.10+. Use `from __future__ import annotations` in every module.
- Full type hints on public functions; docstrings state the formula or contract.
- No global mutable state. Seeds and configs arrive as arguments.
- Physical constants live in one module, never duplicated:
  `IMAGENET_MEAN/STD` in `src/data/transforms.py`, tile geometry in `src/geospatial/tiling.py`,
  class order in `src/data/split.py`.
- Raise `ValueError` for bad arguments, `FileNotFoundError` for missing inputs.
  Never return silently on invalid data.
- Keep functions under ~40 lines; split orchestration (`*.py`) from computation (`metrics.py`).
- Line length 110 (ruff). Fix lint findings, do not add `# noqa` without a reason.
