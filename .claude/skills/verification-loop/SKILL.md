---
name: verification-loop
description: Continuous verification loop — lint, typecheck and run the focused pytest gate after every change.
---

# Continuous verification loop

Run after each meaningful edit, before claiming a task is done.

```bash
./scripts/verify.sh            # ruff + mypy + pytest -m "not slow"
pytest tests/test_<area>.py -q # focused loop while iterating
pytest -m slow -q              # before a training/inference milestone
```

## Rules

- A failing gate blocks the next step. Fix the cause; never skip or xfail without a
  recorded reason.
- Lint findings are fixed in code, not suppressed.
- If a check needs credentials (Earth Engine) or a GPU, say so explicitly instead of
  pretending it ran.
- Report the exact command and its result in the final message.
