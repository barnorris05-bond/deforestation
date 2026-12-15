export type QuadrantId = "Q1" | "Q2" | "Q3" | "Q4";
export type QuadrantFilter = "ALL" | QuadrantId;

export interface GapMetrics {
  iou: number;
  dice: number;
  omission_discrepancy_rate: number;
  commission_discrepancy_rate: number;
  agreement_rate: number;
  q1_share_of_loss: number;
}

export interface McNemarResult {
  statistic: number;
  p_value: number;
  dof: number;
  b: number;
  c: number;
  n_discordant: number;
}

export interface MoransIResult {
  I: number;
  p_value: number;
  permutations: number;
}

export interface BootstrapAreaResult {
  estimate: number;
  lower: number;
  upper: number;
  n_samples: number;
}

export interface GapTileProperties {
  row: number;
  col: number;
  class_T1: string;
  conf_T1: number;
  forest_prob_T1: number;
  class_T2: string;
  conf_T2: number;
  dl_deforestation: number;
  dl_defor_score: number;
  change_category: string;
  gfw_baseline_forest_frac: number;
  gfw_loss_frac: number;
  gfw_deforestation: number;
  gap_quadrant: QuadrantId;
  area_hectares: number;
  center: [number, number];
}

export interface GeoJsonPolygon {
  type: "Polygon";
  coordinates: number[][][];
}

export interface GapFeature {
  type: "Feature";
  id?: string | number;
  geometry: GeoJsonPolygon | null;
  properties: GapTileProperties;
}

export interface GapFeatureCollection {
  type: "FeatureCollection";
  name?: string;
  properties?: Record<string, unknown>;
  features: GapFeature[];
}

export interface GapSummary {
  generated_at: string;
  aoi: {
    region: string;
    crs: string;
    t1_year: number;
    t2_year: number;
  };
  n_tiles: number;
  tile_area_ha: number;
  quadrant_filter?: string | null;
  quadrant_counts: Record<QuadrantId, number>;
  quadrant_area_ha: Record<QuadrantId, number>;
  quadrant_descriptions: Record<QuadrantId, string>;
  metrics: GapMetrics;
  mcnemar: McNemarResult;
  morans_i?: MoransIResult | null;
  bootstrap_area_ha?: BootstrapAreaResult | null;
  driver_attribution_Q1: Record<string, number>;
  change_score_auc?: number | null;
  transition_classes: string[];
  transition_matrix_counts: number[][];
  transition_matrix_area_ha: number[][];
  geojson?: GapFeatureCollection;
}
