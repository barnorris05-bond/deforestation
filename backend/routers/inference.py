"""Patch and bi-temporal inference routers."""

from __future__ import annotations

from typing import Annotated

import numpy as np
from fastapi import APIRouter, File, HTTPException, Query, UploadFile

from backend.config import ALLOWED_CONTENT_TYPES, runtime
from backend.schemas import BiTemporalPredictionResponse, PatchPredictionResponse
from src.geospatial.transitions import deforestation_rule

router = APIRouter(prefix="/api/v1/predict", tags=["inference"])

PatchUpload = Annotated[UploadFile, File(...)]
T1Upload = Annotated[UploadFile, File(..., description="Pre-change T1 satellite patch")]
T2Upload = Annotated[UploadFile, File(..., description="Post-change T2 satellite patch")]


def _validate_upload(file: UploadFile) -> None:
    if file.content_type and file.content_type.lower() not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported content type '{file.content_type}'. Upload PNG, JPEG, or TIFF.",
        )


@router.post("/patch", response_model=PatchPredictionResponse)
async def predict_patch(
    file: PatchUpload,
    include_gradcam: bool = Query(
        default=False,
        description="If true and PyTorch checkpoint is available, returns base64 Grad-CAM overlay.",
    ),
) -> PatchPredictionResponse:
    _validate_upload(file)
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty file uploaded.")

    try:
        input_tensor, rgb_float = runtime.preprocess_image_bytes(raw, file.filename)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    probs, backend_used = runtime.predict_probabilities(input_tensor)
    summary = runtime.summarize_probs(probs)

    gradcam_b64: str | None = None
    if include_gradcam:
        gradcam_b64 = runtime.generate_gradcam_overlay(
            input_tensor, rgb_float, target_class=summary["pred_idx"]
        )

    return PatchPredictionResponse(
        predicted_class=summary["predicted_class"],
        calibrated_confidence=summary["calibrated_confidence"],
        forest_probability=summary["forest_probability"],
        non_forest_probability=summary["non_forest_probability"],
        anthropogenic_probability=summary["anthropogenic_probability"],
        temperature=round(runtime.temperature, 6),
        runtime_backend="onnx" if backend_used == "onnx" else "pytorch",
        top3=summary["top3"],
        probabilities=summary["probabilities"],
        gradcam_overlay_b64=gradcam_b64,
    )


@router.post("/bitemporal", response_model=BiTemporalPredictionResponse)
async def predict_bitemporal(
    t1_file: T1Upload,
    t2_file: T2Upload,
    conf_threshold: float = Query(
        default=0.70,
        ge=0.0,
        le=1.0,
        description="Minimum calibrated confidence threshold for anthropogenic deforestation flag.",
    ),
) -> BiTemporalPredictionResponse:
    _validate_upload(t1_file)
    _validate_upload(t2_file)
    raw_t1 = await t1_file.read()
    raw_t2 = await t2_file.read()
    if not raw_t1 or not raw_t2:
        raise HTTPException(status_code=400, detail="Both t1_file and t2_file must be non-empty.")

    try:
        ten_t1, rgb_t1 = runtime.preprocess_image_bytes(raw_t1, t1_file.filename)
        ten_t2, rgb_t2 = runtime.preprocess_image_bytes(raw_t2, t2_file.filename)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    probs_t1, backend_t1 = runtime.predict_probabilities(ten_t1)
    probs_t2, _ = runtime.predict_probabilities(ten_t2)

    s1 = runtime.summarize_probs(probs_t1)
    s2 = runtime.summarize_probs(probs_t2)

    rule_out = deforestation_rule(
        probs_t1[None, :],
        probs_t2[None, :],
        conf_threshold=conf_threshold,
    )
    deforestation_detected = bool(int(rule_out["deforestation"][0]) == 1)
    defor_score = round(float(rule_out["change_score"][0]), 6)
    change_category = str(rule_out["category"][0])

    spectral_l1 = round(float(np.abs(rgb_t2 - rgb_t1).mean()), 6)
    forest_delta = round(s2["forest_probability"] - s1["forest_probability"], 6)
    conf_delta = round(s2["calibrated_confidence"] - s1["calibrated_confidence"], 6)

    return BiTemporalPredictionResponse(
        class_t1=s1["predicted_class"],
        confidence_t1=s1["calibrated_confidence"],
        class_t2=s2["predicted_class"],
        confidence_t2=s2["calibrated_confidence"],
        transition_label=f"{s1['predicted_class']} -> {s2['predicted_class']}",
        deforestation_detected=deforestation_detected,
        deforestation_change_score=defor_score,
        change_category=change_category,
        forest_prob_delta=forest_delta,
        confidence_delta=conf_delta,
        spectral_l1_delta=spectral_l1,
        temperature=round(runtime.temperature, 6),
        runtime_backend="onnx" if backend_t1 == "onnx" else "pytorch",
        top3_t1=s1["top3"],
        top3_t2=s2["top3"],
    )
