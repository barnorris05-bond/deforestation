"""Google Earth Engine export of cloud-free bi-temporal Sentinel-2 composites.

Live execution needs an authenticated Earth Engine account (``earthengine
authenticate``) and a Cloud project with the Earth Engine API enabled. The
``build_export_plan`` helper is pure Python, so the exact request parameters can
be checked (and unit-tested) before any cloud task starts.
"""

from __future__ import annotations

import argparse
import json
from collections.abc import Sequence
from datetime import date
from pathlib import Path
from typing import Any

from src.config import load_config
from src.utils.logging import get_logger

log = get_logger("gee")

HANSEN_LOSS_YEAR_OFFSET = 2000


def season_window(year: int, start_mmdd: str = "07-01", end_mmdd: str = "09-30") -> tuple[str, str]:
    """Inclusive date strings for the dry-season window of ``year``."""
    start = date.fromisoformat(f"{year}-{start_mmdd}")
    end = date.fromisoformat(f"{year}-{end_mmdd}")
    if end < start:
        raise ValueError("season end must not precede season start")
    return start.isoformat(), end.isoformat()


def validate_aoi(bbox: Sequence[float]) -> list[float]:
    """Validate ``[xmin, ymin, xmax, ymax]`` in WGS84 degrees."""
    if len(bbox) != 4:
        raise ValueError("bbox must have 4 values [xmin, ymin, xmax, ymax]")
    xmin, ymin, xmax, ymax = (float(v) for v in bbox)
    if not (-180 <= xmin < xmax <= 180):
        raise ValueError("longitude bounds must satisfy -180 <= xmin < xmax <= 180")
    if not (-90 <= ymin < ymax <= 90):
        raise ValueError("latitude bounds must satisfy -90 <= ymin < ymax <= 90")
    return [xmin, ymin, xmax, ymax]


def build_export_plan(cfg) -> dict[str, Any]:
    """The exact Drive export tasks, without any Earth Engine call."""
    bbox = validate_aoi(cfg.geospatial.aoi.bbox)
    s2 = cfg.geospatial.sentinel2
    inference = cfg.geospatial.inference
    years = cfg.geospatial.years

    tasks = []
    for tag, year in (("T1", int(years.t1)), ("T2", int(years.t2))):
        start, end = season_window(int(year), cfg.geospatial.season.start, cfg.geospatial.season.end)
        tasks.append(
            {
                "kind": "sentinel2_composite",
                "tag": tag,
                "year": int(year),
                "collection": s2.collection,
                "cloud_probability_collection": s2.cloud_probability_collection,
                "start_date": start,
                "end_date": end,
                "max_cloud_percent": float(s2.max_cloud_percent),
                "cloud_probability_threshold": float(s2.cloud_prob_threshold),
                "bands": ["B4", "B3", "B2"],
                "scale_m": float(s2.gsd),
                "crs": cfg.geospatial.aoi.utm_crs,
                "fileNamePrefix": f"sentinel2_{tag.lower()}_{year}",
                "description": f"Sentinel2_AOI_{tag}_{year}",
            }
        )

    hansen = cfg.geospatial.hansen
    tasks.append(
        {
            "kind": "hansen_gfw",
            "dataset": hansen.dataset,
            "bands": ["treecover2000", "lossyear"],
            "scale_m": float(hansen.gsd),
            "crs": cfg.geospatial.aoi.utm_crs,
            "description": f"Hansen_GFW_Benchmark_{int(years.t1)}_{int(years.t2)}",
            "fileNamePrefix": f"hansen_gfw_{int(years.t1)}_{int(years.t2)}",
        }
    )

    return {
        "aoi": {"name": cfg.geospatial.aoi.name, "bbox": bbox, "crs": cfg.geospatial.aoi.utm_crs},
        "drive_folder": cfg.geospatial.drive_folder,
        "patch_m": float(inference.patch_size) * float(s2.gsd),
        "tasks": tasks,
    }


def initialize_gee(project_id: str | None = None) -> None:
    """Initialise Earth Engine, prompting for authentication on first use."""
    import ee

    try:
        ee.Initialize(project=project_id) if project_id else ee.Initialize()
    except Exception as exc:  # noqa: BLE001 - the CLI flow is interactive on purpose
        log.warning("Earth Engine initialisation failed (%s); starting authentication", exc)
        ee.Authenticate()
        ee.Initialize(project=project_id) if project_id else ee.Initialize()


def mask_s2_clouds(image, cloud_probability_threshold: float = 20.0):
    """Mask clouds, shadows, cirrus and snow with SCL + s2cloudless probability."""

    scl = image.select("SCL")
    valid_scl = (
        scl.neq(1)
        .And(scl.neq(2))
        .And(scl.neq(3))
        .And(scl.neq(8))
        .And(scl.neq(9))
        .And(scl.neq(10))
        .And(scl.neq(11))
    )
    masked = image.updateMask(valid_scl)
    if image.bandNames().contains("cloud_probability").getInfo():
        masked = masked.updateMask(
            image.select("cloud_probability").lt(cloud_probability_threshold)
        )
    return masked.select(["B4", "B3", "B2"])


def build_rgb_composite(plan_task: dict[str, object], aoi, cloud_probability_threshold: float = 20.0):
    """Median cloud-free RGB composite for one date window."""
    import ee

    s2 = (
        ee.ImageCollection(plan_task["collection"])
        .filterBounds(aoi)
        .filterDate(plan_task["start_date"], plan_task["end_date"])
        .filter(ee.Filter.lt("CLOUDY_PIXEL_PERCENTAGE", plan_task["max_cloud_percent"]))
    )
    cloud_prob = (
        ee.ImageCollection(plan_task["cloud_probability_collection"])
        .filterBounds(aoi)
        .filterDate(plan_task["start_date"], plan_task["end_date"])
        .select("probability")
        .rename("cloud_probability")
    )
    joined = ee.ImageCollection(
        ee.Join.saveFirst("cloud_probability").apply(
            primary=s2,
            secondary=cloud_prob,
            condition=ee.Filter.equals(leftField="system:index", rightField="system:index"),
        )
    )
    return joined.map(lambda img: mask_s2_clouds(img, cloud_probability_threshold)).median().toUint16()


def export_bi_temporal_study_area(
    cfg=None,
    project_id: str | None = None,
    dry_run: bool = False,
) -> dict[str, Any]:
    """Start Earth Engine Drive export tasks for T1, T2 and the Hansen benchmark."""
    cfg = cfg or load_config()
    plan = build_export_plan(cfg)
    if dry_run:
        log.info("Dry run: %d export task(s) planned", len(plan["tasks"]))
        return {"plan": plan, "tasks": plan["tasks"], "dry_run": True}

    import ee

    initialize_gee(project_id)
    aoi = ee.Geometry.Rectangle(plan["aoi"]["bbox"])
    folder = plan["drive_folder"]
    started = []

    for task in plan["tasks"]:
        if task["kind"] == "sentinel2_composite":
            image = build_rgb_composite(task, aoi, task["cloud_probability_threshold"]).clip(aoi)
        else:
            image = ee.Image(task["dataset"]).clip(aoi).select(task["bands"]).toUint8()

        export = ee.batch.Export.image.toDrive(
            image=image,
            description=task["description"],
            folder=folder,
            fileNamePrefix=task["fileNamePrefix"],
            region=aoi,
            scale=task["scale_m"],
            crs=task["crs"],
            maxPixels=int(1e10),
        )
        export.start()
        started.append({"description": task["description"], "state": "STARTED"})
        log.info("Started export: %s (%s m)", task["description"], task["scale_m"])

    return {"plan": plan, "tasks": started}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Export Sentinel-2 T1/T2 and Hansen from Earth Engine")
    parser.add_argument("--config", default=None)
    parser.add_argument("--project", default=None, help="Google Cloud project with Earth Engine enabled")
    parser.add_argument("--dry-run", action="store_true", help="Print the export plan only")
    parser.add_argument("--plan-out", default=None, help="Write the plan JSON to this path")
    args = parser.parse_args(argv)

    cfg = load_config(args.config)
    result = export_bi_temporal_study_area(cfg, project_id=args.project, dry_run=args.dry_run)
    plan = result["plan"]
    print(json.dumps(plan, indent=2))
    if args.plan_out:
        Path(args.plan_out).parent.mkdir(parents=True, exist_ok=True)
        Path(args.plan_out).write_text(json.dumps(plan, indent=2), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
