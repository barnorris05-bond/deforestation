#!/usr/bin/env bash
# Continuous verification gate: lint, types, fast tests, then slow end-to-end tests.
# Usage: ./scripts/verify.sh [--slow]
set -uo pipefail

PY="python"
if [ -x ".venv/Scripts/python.exe" ]; then
  PY=".venv/Scripts/python.exe"
elif [ -x ".venv/bin/python" ]; then
  PY=".venv/bin/python"
fi

status=0
echo "== ruff =="
"$PY" -m ruff check src tests scripts || status=1

echo "== mypy =="
"$PY" -m mypy src || status=1

echo "== pytest (fast) =="
"$PY" -m pytest -m "not slow" -q || status=1

if [ "${1:-}" = "--slow" ]; then
  echo "== pytest (slow) =="
  "$PY" -m pytest -m "slow" -q || status=1
fi

if [ "$status" -eq 0 ]; then
  echo "VERIFY: PASS"
else
  echo "VERIFY: FAIL"
fi
exit "$status"
