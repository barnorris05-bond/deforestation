"""CLI wrapper: metrics, calibration and Grad-CAM for a locked checkpoint.

Usage:
    python scripts/evaluate.py --split test --checkpoint outputs/checkpoints/best_resnet50_eurosat.pt
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from src.evaluation.cli import main  # noqa: E402

if __name__ == "__main__":
    raise SystemExit(main())
