"""Health check router."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter

from backend.config import runtime, settings
from backend.schemas import HealthResponse

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health", response_model=HealthResponse)
def get_health() -> HealthResponse:
    onnx_ready = runtime.get_ort_session() is not None
    pytorch_ready = runtime.get_torch_model() is not None
    timestamps = runtime.artifact_timestamps()
    artifacts_ready = all(ts is not None for ts in timestamps.values())

    mode: Literal["onnx", "pytorch", "artifacts_only"]
    if onnx_ready:
        mode = "onnx"
    elif pytorch_ready:
        mode = "pytorch"
    else:
        mode = "artifacts_only"

    status: Literal["ok", "degraded"] = (
        "ok" if (onnx_ready or pytorch_ready or artifacts_ready) else "degraded"
    )
    return HealthResponse(
        status=status,
        runtime_mode=mode,
        onnx_ready=onnx_ready,
        pytorch_ready=pytorch_ready,
        calibration_temperature=round(runtime.temperature, 6),
        artifacts_ready=artifacts_ready,
        artifact_timestamps=timestamps,
        gee_project_configured=bool(settings.gee_project_id),
    )
