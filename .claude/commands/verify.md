---
description: Run the full verification gate (lint, types, tests) and report failures.
---

Run `./scripts/verify.sh`. Then:

1. If ruff or mypy fails, fix the reported code and re-run only that tool.
2. If pytest fails, open the failing test, decide whether the code or the expectation is
   wrong (check the methodology formula), fix it, and re-run that test file.
3. Run `pytest -m slow -q` when the change touches training, calibration or inference.
4. Summarize: commands run, pass/fail, and anything not verified (GPU, live GEE).
