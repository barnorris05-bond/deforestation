"""CLI wrapper: build stratified EuroSAT manifests.

Usage:
    python scripts/prepare_data.py --config configs/experiment_config.yaml
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from src.data.cli import main_prepare  # noqa: E402

if __name__ == "__main__":
    raise SystemExit(main_prepare())
