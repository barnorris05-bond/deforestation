"""Strict Pydantic v2 schemas for the Deforestation & GFW Gap Analysis API."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    runtime_mode: Literal["onnx", "pytorch", "artifacts_only"]
    onnx_ready: bool
    pytorch_ready: bool
    calibration_temperature: float = Field(..., gt=0.0)
    artifacts_ready: bool
    artifact_timestamps: dict[str, str | None]
    gee_project_configured: bool


class PerClassMetricSchema(BaseModel):
    label: int
    class_name: str
    precision: float
    recall: float
    f1: float
    iou: float
    support: int


class MetricsSummaryResponse(BaseModel):
    generated_at: str
    split: str
    architecture: str
    total_parameters: int
    dataset: dict[str, Any]
    accuracy: float
    macro_f1: float
    micro_f1: float
    cohen_kappa: float
    n_samples: int
    temperature: float
    ece_before: float
    ece_after: float
    nll_before: float
    nll_after: float
    n_bins: int
    per_class: list[PerClassMetricSchema]
    classes: list[str]
    confusion_matrix: list[list[int]]
    normalized_confusion_matrix: list[list[float]]


class GapAnalysisResponse(BaseModel):
    generated_at: str
    aoi: dict[str, Any]
    n_tiles: int
    tile_area_ha: float
    quadrant_filter: str | None = None
    quadrant_counts: dict[str, int]
    quadrant_area_ha: dict[str, float]
    quadrant_descriptions: dict[str, str]
    metrics: dict[str, float]
    mcnemar: dict[str, Any]
    morans_i: dict[str, Any] | None = None
    bootstrap_area_ha: dict[str, Any] | None = None
    driver_attribution_Q1: dict[str, float]
    change_score_auc: float | None = None
    transition_classes: list[str]
    transition_matrix_counts: list[list[int]]
    transition_matrix_area_ha: list[list[float]]
    geojson: dict[str, Any]


class ClassProbability(BaseModel):
    class_name: str
    probability: float = Field(..., ge=0.0, le=1.0)


class PatchPredictionResponse(BaseModel):
    predicted_class: str
    calibrated_confidence: float = Field(..., ge=0.0, le=1.0)
    forest_probability: float = Field(..., ge=0.0, le=1.0)
    non_forest_probability: float = Field(..., ge=0.0, le=1.0)
    anthropogenic_probability: float = Field(..., ge=0.0, le=1.0)
    temperature: float
    runtime_backend: Literal["onnx", "pytorch"]
    top3: list[ClassProbability]
    probabilities: dict[str, float]
    gradcam_overlay_b64: str | None = None


class BiTemporalPredictionResponse(BaseModel):
    class_t1: str
    confidence_t1: float = Field(..., ge=0.0, le=1.0)
    class_t2: str
    confidence_t2: float = Field(..., ge=0.0, le=1.0)
    transition_label: str
    deforestation_detected: bool
    deforestation_change_score: float = Field(..., ge=0.0, le=1.0)
    change_category: str
    forest_prob_delta: float
    confidence_delta: float
    spectral_l1_delta: float
    temperature: float
    runtime_backend: Literal["onnx", "pytorch"]
    top3_t1: list[ClassProbability]
    top3_t2: list[ClassProbability]


class ErrorResponse(BaseModel):
    error: str
    detail: str


class GeeStatusResponse(BaseModel):
    project_configured: bool
    project_id_masked: str | None = None
    dry_run_plan_available: bool
    aoi: dict[str, Any]
    drive_folder: str
    patch_m: float
    tasks: list[dict[str, Any]]


class GeoTiffGapSummaryResponse(BaseModel):
    n_tiles: int
    tile_area_ha: float
    quadrant_counts: dict[str, int]
    quadrant_area_ha: dict[str, float]
    metrics: dict[str, float]
    mcnemar: dict[str, Any]
    driver_attribution_Q1: dict[str, float]
    temperature_applied: float | None = None
