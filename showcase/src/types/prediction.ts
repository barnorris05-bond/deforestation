export const EUROSAT_CLASSES = [
  "AnnualCrop",
  "Forest",
  "HerbaceousVegetation",
  "Highway",
  "Industrial",
  "Pasture",
  "PermanentCrop",
  "Residential",
  "River",
  "SeaLake",
] as const;

export type EurosatClassName = (typeof EUROSAT_CLASSES)[number];

export const ANTHROPOGENIC_CLASSES: ReadonlySet<string> = new Set([
  "AnnualCrop",
  "Pasture",
  "PermanentCrop",
  "Highway",
  "Industrial",
  "Residential",
]);

export interface ClassProbability {
  class_name: string;
  probability: number;
}

export interface PatchPrediction {
  predicted_class: string;
  calibrated_confidence: number;
  forest_probability: number;
  non_forest_probability: number;
  anthropogenic_probability: number;
  temperature: number;
  runtime_backend: string;
  top3: ClassProbability[];
  probabilities: Record<string, number>;
  gradcam_overlay_b64?: string | null;
  is_demo_fallback?: boolean;
}

export interface BiTemporalPrediction {
  class_t1: string;
  confidence_t1: number;
  class_t2: string;
  confidence_t2: number;
  transition_label: string;
  deforestation_detected: boolean;
  deforestation_change_score: number;
  change_category: string;
  forest_prob_delta: number;
  confidence_delta: number;
  spectral_l1_delta: number;
  temperature: number;
  runtime_backend: string;
  top3_t1: ClassProbability[];
  top3_t2: ClassProbability[];
  is_demo_fallback?: boolean;
}

export interface GradcamSample {
  id: string;
  filename: string;
  true_class: string;
  predicted_class: string;
  calibrated_confidence: number;
  target_layer: string;
  image_size: number;
  original_png_b64: string;
  gradcam_overlay_b64: string | null;
}

export interface GradcamSamplesPayload {
  generated_at: string;
  temperature: number;
  target_layer: string;
  samples: GradcamSample[];
}

export interface ProbabilityRow {
  className: string;
  probability: number | null;
}
