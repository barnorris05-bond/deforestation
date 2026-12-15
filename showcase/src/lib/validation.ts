import type {
  GapFeatureCollection,
  GapSummary,
  QuadrantId,
} from "@/types/gapAnalysis";
import type { HealthStatus, MetricsSummary } from "@/types/metrics";
import type {
  BiTemporalPrediction,
  GradcamSample,
  GradcamSamplesPayload,
  PatchPrediction,
} from "@/types/prediction";
import type { IntegritySummary } from "@/types/portal";

type UnknownRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function isString(value: unknown): value is string {
  return typeof value === "string";
}

export function isQuadrantId(value: unknown): value is QuadrantId {
  return value === "Q1" || value === "Q2" || value === "Q3" || value === "Q4";
}

export function validateHealth(value: unknown): HealthStatus | null {
  if (!isRecord(value)) return null;
  if (value.status !== "ok" && value.status !== "degraded") return null;
  if (!isString(value.runtime_mode)) return null;
  if (typeof value.onnx_ready !== "boolean") return null;
  return value as unknown as HealthStatus;
}

export function validateMetrics(value: unknown): MetricsSummary | null {
  if (!isRecord(value)) return null;
  const numericKeys = [
    "accuracy",
    "macro_f1",
    "micro_f1",
    "cohen_kappa",
    "n_samples",
    "temperature",
    "ece_before",
    "ece_after",
    "nll_before",
    "nll_after",
    "n_bins",
    "total_parameters",
  ] as const;
  for (const key of numericKeys) {
    if (!isFiniteNumber(value[key])) return null;
  }
  if (
    !isString(value.generated_at) ||
    !isString(value.split) ||
    !isString(value.architecture) ||
    !isRecord(value.dataset)
  ) {
    return null;
  }
  if (!Array.isArray(value.classes) || !value.classes.every(isString)) {
    return null;
  }
  const classCount = value.classes.length;
  if (classCount !== 10) return null;
  if (!Array.isArray(value.per_class) || value.per_class.length !== classCount) {
    return null;
  }
  for (const item of value.per_class) {
    if (!isRecord(item)) return null;
    if (
      !isString(item.class_name) ||
      !isFiniteNumber(item.label) ||
      !isFiniteNumber(item.precision) ||
      !isFiniteNumber(item.recall) ||
      !isFiniteNumber(item.f1) ||
      !isFiniteNumber(item.iou) ||
      !isFiniteNumber(item.support)
    ) {
      return null;
    }
  }
  const matrix = value.confusion_matrix;
  const normalized = value.normalized_confusion_matrix;
  if (
    !Array.isArray(matrix) ||
    matrix.length !== classCount ||
    !matrix.every(
      (row) =>
        Array.isArray(row) &&
        row.length === classCount &&
        row.every(isFiniteNumber)
    )
  ) {
    return null;
  }
  if (
    !Array.isArray(normalized) ||
    normalized.length !== classCount ||
    !normalized.every(
      (row) =>
        Array.isArray(row) &&
        row.length === classCount &&
        row.every(isFiniteNumber)
    )
  ) {
    return null;
  }
  return value as unknown as MetricsSummary;
}

function hasQuadrantCounts(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return ["Q1", "Q2", "Q3", "Q4"].every((q) => isFiniteNumber(value[q]));
}

export function validateGapSummary(value: unknown): GapSummary | null {
  if (!isRecord(value)) return null;
  if (
    !isString(value.generated_at) ||
    !isRecord(value.aoi) ||
    !isFiniteNumber(value.n_tiles) ||
    !isFiniteNumber(value.tile_area_ha) ||
    !hasQuadrantCounts(value.quadrant_counts) ||
    !hasQuadrantCounts(value.quadrant_area_ha) ||
    !isRecord(value.quadrant_descriptions) ||
    !isRecord(value.metrics) ||
    !isRecord(value.mcnemar)
  ) {
    return null;
  }
  if (
    !isFiniteNumber(value.mcnemar.statistic) ||
    !isFiniteNumber(value.mcnemar.p_value) ||
    !Array.isArray(value.transition_classes) ||
    !Array.isArray(value.transition_matrix_counts) ||
    !Array.isArray(value.transition_matrix_area_ha)
  ) {
    return null;
  }
  if (value.geojson !== undefined && value.geojson !== null) {
    if (!isRecord(value.geojson) || !Array.isArray(value.geojson.features)) {
      return null;
    }
  }
  if (value.morans_i !== undefined && value.morans_i !== null) {
    if (
      !isRecord(value.morans_i) ||
      !isFiniteNumber(value.morans_i.I) ||
      !isFiniteNumber(value.morans_i.p_value)
    ) {
      return null;
    }
  }
  return value as unknown as GapSummary;
}

export function validateFeatureCollection(
  value: unknown
): GapFeatureCollection | null {
  if (!isRecord(value)) return null;
  if (value.type !== "FeatureCollection" || !Array.isArray(value.features)) {
    return null;
  }
  return value as unknown as GapFeatureCollection;
}

export function validateGradcamSample(value: unknown): GradcamSample | null {
  if (!isRecord(value)) return null;
  if (
    !isString(value.id) ||
    !isString(value.filename) ||
    !isString(value.true_class) ||
    !isString(value.predicted_class) ||
    !isFiniteNumber(value.calibrated_confidence) ||
    !isString(value.original_png_b64)
  ) {
    return null;
  }
  if (
    value.gradcam_overlay_b64 !== null &&
    value.gradcam_overlay_b64 !== undefined &&
    !isString(value.gradcam_overlay_b64)
  ) {
    return null;
  }
  return {
    id: value.id,
    filename: value.filename,
    true_class: value.true_class,
    predicted_class: value.predicted_class,
    calibrated_confidence: value.calibrated_confidence,
    target_layer: isString(value.target_layer)
      ? value.target_layer
      : "not reported",
    image_size: isFiniteNumber(value.image_size) ? value.image_size : 0,
    original_png_b64: value.original_png_b64,
    gradcam_overlay_b64: isString(value.gradcam_overlay_b64)
      ? value.gradcam_overlay_b64
      : null,
  };
}

export function validateGradcamPayload(
  value: unknown
): GradcamSamplesPayload | null {
  if (!isRecord(value) || !Array.isArray(value.samples)) return null;
  const samples = value.samples
    .map(validateGradcamSample)
    .filter((item): item is GradcamSample => item !== null);
  if (samples.length === 0) return null;
  return {
    generated_at: isString(value.generated_at) ? value.generated_at : "",
    temperature: isFiniteNumber(value.temperature) ? value.temperature : 1,
    target_layer: isString(value.target_layer)
      ? value.target_layer
      : "not reported",
    samples,
  };
}

function validTop3(value: unknown): boolean {
  if (!Array.isArray(value)) return false;
  return value.every(
    (item) =>
      isRecord(item) &&
      isString(item.class_name) &&
      isFiniteNumber(item.probability)
  );
}

export function validatePatchPrediction(
  value: unknown
): PatchPrediction | null {
  if (!isRecord(value)) return null;
  if (
    !isString(value.predicted_class) ||
    !isFiniteNumber(value.calibrated_confidence) ||
    !isFiniteNumber(value.forest_probability) ||
    !isFiniteNumber(value.non_forest_probability) ||
    !isFiniteNumber(value.anthropogenic_probability) ||
    !isFiniteNumber(value.temperature) ||
    !isString(value.runtime_backend) ||
    !validTop3(value.top3) ||
    !isRecord(value.probabilities)
  ) {
    return null;
  }
  const probabilities = value.probabilities;
  if (!Object.values(probabilities).every(isFiniteNumber)) return null;
  return value as unknown as PatchPrediction;
}

export function validateBiTemporalPrediction(
  value: unknown
): BiTemporalPrediction | null {
  if (!isRecord(value)) return null;
  if (
    !isString(value.class_t1) ||
    !isString(value.class_t2) ||
    !isFiniteNumber(value.confidence_t1) ||
    !isFiniteNumber(value.confidence_t2) ||
    !isString(value.transition_label) ||
    typeof value.deforestation_detected !== "boolean" ||
    !isFiniteNumber(value.deforestation_change_score) ||
    !isString(value.change_category) ||
    !isFiniteNumber(value.forest_prob_delta) ||
    !isFiniteNumber(value.confidence_delta) ||
    !isFiniteNumber(value.spectral_l1_delta) ||
    !isFiniteNumber(value.temperature) ||
    !isString(value.runtime_backend) ||
    !validTop3(value.top3_t1) ||
    !validTop3(value.top3_t2)
  ) {
    return null;
  }
  return value as unknown as BiTemporalPrediction;
}

export function validateIntegritySummary(
  value: unknown
): IntegritySummary | null {
  if (!isRecord(value)) return null;
  if (
    !isString(value.generated_at) ||
    !isString(value.verification_scope) ||
    !isRecord(value.workspace_audit) ||
    !isRecord(value.pytest) ||
    !isRecord(value.splits) ||
    !isRecord(value.onnx_parity) ||
    !isRecord(value.checkpoint) ||
    !Array.isArray(value.notes)
  ) {
    return null;
  }
  const audit = value.workspace_audit;
  const pytest = value.pytest;
  const splits = value.splits;
  const parity = value.onnx_parity;
  const checkpoint = value.checkpoint;
  if (
    !isFiniteNumber(audit.checks_passed) ||
    !isFiniteNumber(audit.checks_total) ||
    !isString(audit.status) ||
    !isFiniteNumber(pytest.passed) ||
    !isFiniteNumber(pytest.failed) ||
    !isFiniteNumber(splits.train) ||
    !isFiniteNumber(splits.val) ||
    !isFiniteNumber(splits.test) ||
    !isFiniteNumber(splits.path_overlaps) ||
    !isFiniteNumber(splits.md5_overlaps) ||
    typeof splits.stratification_identical !== "boolean" ||
    !isFiniteNumber(parity.n_parity_samples) ||
    !isFiniteNumber(parity.top1_agreement) ||
    !isFiniteNumber(parity.max_abs_diff) ||
    !isFiniteNumber(parity.mean_abs_diff) ||
    !isFiniteNumber(parity.tolerance) ||
    !isString(parity.model_path) ||
    !isString(checkpoint.filename) ||
    !isFiniteNumber(checkpoint.size_bytes)
  ) {
    return null;
  }
  return value as unknown as IntegritySummary;
}

export function describeApiError(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "The request could not be completed.";
}
