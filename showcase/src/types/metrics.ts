export interface DatasetInfo {
  name: string;
  total_patches: number;
  splits: {
    train: number;
    val: number;
    test: number;
  };
  gsd_meters: number;
  patch_pixels: number;
  tile_physical_meters: number;
  tile_area_hectares: number;
}

export interface PerClassMetric {
  label: number;
  class_name: string;
  precision: number;
  recall: number;
  f1: number;
  iou: number;
  support: number;
}

export interface MetricsSummary {
  generated_at: string;
  split: string;
  architecture: string;
  total_parameters: number;
  dataset: DatasetInfo;
  accuracy: number;
  macro_f1: number;
  micro_f1: number;
  cohen_kappa: number;
  n_samples: number;
  temperature: number;
  ece_before: number;
  ece_after: number;
  nll_before: number;
  nll_after: number;
  n_bins: number;
  per_class: PerClassMetric[];
  classes: string[];
  confusion_matrix: number[][];
  normalized_confusion_matrix: number[][];
}

export interface HealthStatus {
  status: "ok" | "degraded";
  runtime_mode: string;
  onnx_ready: boolean;
  pytorch_ready?: boolean;
  calibration_temperature?: number;
  artifacts_ready?: boolean;
  artifact_timestamps?: Record<string, string | null>;
  gee_project_configured?: boolean;
  proxy_target?: string;
}

export interface ConfusionCell {
  row: number;
  col: number;
  trueClass: string;
  predictedClass: string;
  count: number;
  rowTotal: number;
  rowShare: number;
  rowMisclassificationRate: number;
  isDiagonal: boolean;
}
