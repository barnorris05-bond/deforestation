"""Geospatial GeoTIFF sliding-window inference and Google Earth Engine status routes."""

from __future__ import annotations

import json
import tempfile
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, File, HTTPException, Query, UploadFile

from backend.config import ROOT, runtime, settings
from backend.schemas import GeeStatusResponse, GeoTiffGapSummaryResponse
from src.analysis.gap_analysis import run_gap_analysis
from src.config import load_config
from src.geospatial.gee import build_export_plan
from src.geospatial.inference import run_from_files

router = APIRouter(prefix="/api/v1", tags=["geospatial"])

GeoTiffT1 = Annotated[UploadFile, File(..., description="Co-registered T1 Sentinel-2 GeoTIFF")]
GeoTiffT2 = Annotated[UploadFile, File(..., description="Co-registered T2 Sentinel-2 GeoTIFF")]
GeoTiffHansen = Annotated[
    UploadFile,
    File(..., description="Hansen treecover2000 + lossyear GeoTIFF"),
]


@router.get("/gee/status", response_model=GeeStatusResponse)
def get_gee_status() -> GeeStatusResponse:
    """Return Google Earth Engine export configuration & dry-run plan tasks."""
    plan_path = ROOT / "outputs/real_eurosat/gee_plan.json"
    if plan_path.exists():
        plan = json.loads(plan_path.read_text(encoding="utf-8"))
        dry_run_available = True
    else:
        cfg = load_config()
        plan = build_export_plan(cfg)
        dry_run_available = False

    pid = settings.gee_project_id
    masked = f"{pid[:4]}...{pid[-3:]}" if len(pid) > 8 else ("configured" if pid else None)
    return GeeStatusResponse(
        project_configured=bool(pid),
        project_id_masked=masked,
        dry_run_plan_available=dry_run_available,
        aoi=plan["aoi"],
        drive_folder=str(plan["drive_folder"]),
        patch_m=float(plan["patch_m"]),
        tasks=list(plan["tasks"]),
    )


@router.post("/predict/geotiff-bitemporal", response_model=GeoTiffGapSummaryResponse)
async def predict_geotiff_bitemporal(
    t1_tif: GeoTiffT1,
    t2_tif: GeoTiffT2,
    hansen_tif: GeoTiffHansen,
    apply_temperature: bool = Query(default=True),
) -> GeoTiffGapSummaryResponse:
    """Run windowed GeoTIFF bi-temporal inference + GFW gap analysis using PyTorch."""
    if not settings.pytorch_checkpoint_path.exists():
        raise HTTPException(
            status_code=503,
            detail="PyTorch checkpoint not available on this server for GeoTIFF inference.",
        )

    raw_t1 = await t1_tif.read()
    raw_t2 = await t2_tif.read()
    raw_hansen = await hansen_tif.read()
    if not raw_t1 or not raw_t2 or not raw_hansen:
        raise HTTPException(
            status_code=400,
            detail="t1_tif, t2_tif, and hansen_tif must all be non-empty GeoTIFF files.",
        )

    cfg = load_config(str(ROOT / "configs/local_ultra5_config.yaml"))
    temperature = runtime.temperature if apply_temperature else None

    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        p_t1 = tmp_dir / "t1.tif"
        p_t2 = tmp_dir / "t2.tif"
        p_hansen = tmp_dir / "hansen.tif"
        p_t1.write_bytes(raw_t1)
        p_t2.write_bytes(raw_t2)
        p_hansen.write_bytes(raw_hansen)

        try:
            tiles_df = run_from_files(
                checkpoint=str(settings.pytorch_checkpoint_path),
                t1_tif=str(p_t1),
                t2_tif=str(p_t2),
                hansen_tif=str(p_hansen),
                config=cfg,
                device="cpu",
                out_size=settings.image_size,
                temperature=temperature,
            )
            summary = run_gap_analysis(
                tiles_df,
                cfg=cfg,
                moran_permutations=0,
                n_boot=0,
                out_dir=tmp_dir / "eval",
            )
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"GeoTIFF processing error: {exc}") from exc

    return GeoTiffGapSummaryResponse(
        n_tiles=int(summary["n_tiles"]),
        tile_area_ha=float(summary["tile_area_ha"]),
        quadrant_counts=summary["quadrant_counts"],
        quadrant_area_ha=summary["quadrant_area_ha"],
        metrics=summary["metrics"],
        mcnemar=summary["mcnemar"],
        driver_attribution_Q1=summary["driver_attribution_Q1"],
        temperature_applied=temperature,
    )
