"""CLI wrapper: two-phase ResNet50 training.

Usage:
    python scripts/train.py --config configs/experiment_config.yaml
    python scripts/train.py --phase1-epochs 3 --phase2-epochs 5 --device cuda
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from src.training.cli import main  # noqa: E402

if __name__ == "__main__":
    raise SystemExit(main())
