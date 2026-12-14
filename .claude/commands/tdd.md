---
description: Start a change test-first, following the repository TDD rules.
---

1. Read `.claude/rules/tdd.md` and the methodology section that defines the math.
2. Write the failing test in the matching `tests/test_*.py` file. State the formula in a
   comment when it is non-obvious.
3. Run it: `pytest tests/test_<file>.py::<test> -q` and confirm it fails for the right reason.
4. Implement the smallest change in `src/` that satisfies the formula and contracts.
5. Re-run the focused test, then the full fast gate.
