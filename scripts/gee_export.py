"""CLI wrapper: Earth Engine Sentinel-2 / Hansen export.

Usage:
    python scripts/gee_export.py --dry-run
    python scripts/gee_export.py --project my-gee-project
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from src.geospatial.gee import main  # noqa: E402

if __name__ == "__main__":
    raise SystemExit(main())
