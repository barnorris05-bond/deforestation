"""Metrics and Q1-Q4 spatial gap analysis routers."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, HTTPException, Query

from backend.config import runtime
from backend.schemas import GapAnalysisResponse, MetricsSummaryResponse

router = APIRouter(prefix="/api/v1", tags=["telemetry"])


@router.get("/metrics", response_model=MetricsSummaryResponse)
def get_metrics() -> MetricsSummaryResponse:
    try:
        payload = runtime.load_artifact_json("metrics_summary.json")
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return MetricsSummaryResponse(**payload)


@router.get("/gap-analysis", response_model=GapAnalysisResponse)
def get_gap_analysis(
    quadrant: Literal["Q1", "Q2", "Q3", "Q4"] | None = Query(
        default=None,
        description="Optional spatial gap quadrant filter (Q1, Q2, Q3, or Q4).",
    ),
) -> GapAnalysisResponse:
    try:
        summary = runtime.load_artifact_json("gap_analysis_summary.json")
        geojson = runtime.load_artifact_json("quadrants_sample.geojson")
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    if quadrant is not None:
        filtered_features = [
            f
            for f in geojson.get("features", [])
            if f.get("properties", {}).get("gap_quadrant") == quadrant
        ]
        geojson = {
            **geojson,
            "properties": {
                **geojson.get("properties", {}),
                "quadrant_filter": quadrant,
                "filtered_tiles": len(filtered_features),
            },
            "features": filtered_features,
        }

    return GapAnalysisResponse(
        **summary,
        quadrant_filter=quadrant,
        geojson=geojson,
    )
