"""CLI wrapper: inference + GFW four-quadrant gap analysis.

Usage:
    python scripts/gap_analysis.py --tiles outputs/tables/inference_tiles.csv
    python scripts/gap_analysis.py --t1 data/sentinel2_aoi/t1.tif --t2 data/sentinel2_aoi/t2.tif \
        --hansen data/gfw_benchmarks/hansen.tif \
        --checkpoint outputs/checkpoints/best_resnet50_eurosat.pt
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from src.analysis.gap_analysis import main  # noqa: E402

if __name__ == "__main__":
    raise SystemExit(main())
