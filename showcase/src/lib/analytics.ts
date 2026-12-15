import type { PortalAlert } from "@/types/alerts";
import type {
  GapFeature,
  GapFeatureCollection,
  QuadrantId,
} from "@/types/gapAnalysis";
import type { ConfusionCell } from "@/types/metrics";
import type { ProbabilityRow } from "@/types/prediction";
import { QUADRANT_ORDER } from "@/lib/portalData";

/**
 * Numerically stable softmax with optional temperature scaling:
 * p_i = exp(z_i / T) / sum_j exp(z_j / T).
 */
export function stableSoftmax(
  logits: readonly number[],
  temperature = 1
): number[] {
  if (logits.length === 0) return [];
  if (!Number.isFinite(temperature) || temperature <= 0) {
    throw new Error("Temperature must be a positive finite number.");
  }
  if (!logits.every(Number.isFinite)) {
    throw new Error("Logits must be finite numbers.");
  }
  const scaled = logits.map((value) => value / temperature);
  const max = Math.max(...scaled);
  const exps = scaled.map((value) => Math.exp(value - max));
  const sum = exps.reduce((acc, value) => acc + value, 0);
  if (sum <= 0 || !Number.isFinite(sum)) {
    throw new Error("Softmax could not be normalized.");
  }
  return exps.map((value) => value / sum);
}

export function buildConfusionCells(
  classes: readonly string[],
  matrix: readonly (readonly number[])[],
  normalizedMatrix?: readonly (readonly number[])[]
): ConfusionCell[] {
  const cells: ConfusionCell[] = [];
  for (let row = 0; row < classes.length; row++) {
    const rowValues = matrix[row] ?? [];
    const rowTotal = rowValues.reduce((acc, value) => acc + value, 0);
    const diagonal = rowValues[row] ?? 0;
    const rowMisclassificationRate =
      rowTotal > 0 ? Math.max(0, 1 - diagonal / rowTotal) : 0;
    for (let col = 0; col < classes.length; col++) {
      const count = rowValues[col] ?? 0;
      const providedShare = normalizedMatrix?.[row]?.[col];
      const rowShare =
        typeof providedShare === "number" && Number.isFinite(providedShare)
          ? providedShare
          : rowTotal > 0
            ? count / rowTotal
            : 0;
      cells.push({
        row,
        col,
        trueClass: classes[row],
        predictedClass: classes[col],
        count,
        rowTotal,
        rowShare,
        rowMisclassificationRate,
        isDiagonal: row === col,
      });
    }
  }
  return cells;
}

export function getProbabilityRows(
  probabilities: Record<string, number> | null | undefined,
  classes: readonly string[]
): { rows: ProbabilityRow[]; normalized: boolean; total: number } {
  if (!probabilities) {
    return {
      rows: classes.map((className) => ({ className, probability: null })),
      normalized: false,
      total: 0,
    };
  }

  const rawValues = classes.map((className) => {
    const value = probabilities[className];
    return typeof value === "number" && Number.isFinite(value)
      ? Math.max(0, value)
      : null;
  });
  const complete = rawValues.every((value): value is number => value !== null);
  const total = rawValues.reduce<number>(
    (acc, value) => acc + (value ?? 0),
    0
  );

  const rows: ProbabilityRow[] = classes.map((className, index) => {
    const value = rawValues[index];
    if (value === null) return { className, probability: null };
    if (complete && total > 0) {
      return { className, probability: value / total };
    }
    return { className, probability: value };
  });

  rows.sort((a, b) => (b.probability ?? -1) - (a.probability ?? -1));

  return {
    rows,
    normalized: complete && total > 0,
    total,
  };
}

export interface VerificationGauge {
  total: number;
  verified: number;
  pending: number;
  rate: number;
}

export function computeVerificationGauge(
  alerts: readonly PortalAlert[]
): VerificationGauge {
  const total = alerts.length;
  const verified = alerts.filter((alert) => alert.status === "VERIFIED").length;
  return {
    total,
    verified,
    pending: total - verified,
    rate: total > 0 ? verified / total : 0,
  };
}

export interface RegionSector {
  id: string;
  rowBand: number;
  colBand: number;
  label: string;
  tileCount: number;
  lossPercent: number;
  gapIntensity: number;
  alertCount: number;
  dominantQuadrant: QuadrantId;
  lat: number;
  lon: number;
  featureIds: string[];
}

export function getFeatureKey(feature: GapFeature): string {
  return String(
    feature.id ?? `${feature.properties.row}-${feature.properties.col}`
  );
}

function bandIndex(
  value: number,
  sortedValues: readonly number[],
  bands: number
): number {
  const index = sortedValues.indexOf(value);
  if (index < 0 || sortedValues.length === 0) return 0;
  return Math.min(bands - 1, Math.floor((index * bands) / sortedValues.length));
}

/**
 * Groups the real 15x15 tile grid into at most 5x5 coordinate sectors.
 * Sector names are derived from row/column position; the data has no named sub-basins.
 */
export function buildRegionSectors(
  collection: GapFeatureCollection | null
): RegionSector[] {
  if (!collection) return [];
  const features = collection.features.filter(
    (feature): feature is GapFeature =>
      !!feature &&
      !!feature.properties &&
      Number.isFinite(feature.properties.row) &&
      Number.isFinite(feature.properties.col) &&
      Array.isArray(feature.properties.center) &&
      feature.properties.center.length === 2 &&
      feature.properties.center.every(Number.isFinite)
  );
  if (features.length === 0) return [];

  const rows = Array.from(
    new Set(features.map((feature) => feature.properties.row))
  ).sort((a, b) => a - b);
  const cols = Array.from(
    new Set(features.map((feature) => feature.properties.col))
  ).sort((a, b) => a - b);
  const rowBands = Math.min(5, rows.length);
  const colBands = Math.min(5, cols.length);

  interface Accumulator {
    rowBand: number;
    colBand: number;
    tileCount: number;
    lossSum: number;
    alerts: number;
    quadrantCounts: Record<QuadrantId, number>;
    latSum: number;
    lonSum: number;
    featureIds: string[];
  }

  const groups = new Map<string, Accumulator>();
  for (const feature of features) {
    const p = feature.properties;
    const rowBand = bandIndex(p.row, rows, rowBands);
    const colBand = bandIndex(p.col, cols, colBands);
    const key = `${rowBand}-${colBand}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        rowBand,
        colBand,
        tileCount: 0,
        lossSum: 0,
        alerts: 0,
        quadrantCounts: { Q1: 0, Q2: 0, Q3: 0, Q4: 0 },
        latSum: 0,
        lonSum: 0,
        featureIds: [],
      };
      groups.set(key, group);
    }
    group.tileCount += 1;
    group.featureIds.push(getFeatureKey(feature));
    group.lossSum += Number.isFinite(p.gfw_loss_frac) ? p.gfw_loss_frac : 0;
    if (
      p.gap_quadrant === "Q1" ||
      p.gap_quadrant === "Q2" ||
      p.gap_quadrant === "Q3"
    ) {
      group.alerts += 1;
    }
    if (QUADRANT_ORDER.includes(p.gap_quadrant)) {
      group.quadrantCounts[p.gap_quadrant] += 1;
    }
    group.latSum += p.center[1];
    group.lonSum += p.center[0];
  }

  return Array.from(groups.values())
    .map((group) => {
      let dominant: QuadrantId = "Q4";
      for (const quadrant of QUADRANT_ORDER) {
        if (group.quadrantCounts[quadrant] > group.quadrantCounts[dominant]) {
          dominant = quadrant;
        }
      }
      return {
        id: `sector-${group.rowBand}-${group.colBand}`,
        rowBand: group.rowBand,
        colBand: group.colBand,
        label: `R${group.rowBand + 1}·C${group.colBand + 1}`,
        tileCount: group.tileCount,
        lossPercent:
          group.tileCount > 0 ? (group.lossSum / group.tileCount) * 100 : 0,
        gapIntensity:
          group.tileCount > 0 ? (group.alerts / group.tileCount) * 100 : 0,
        alertCount: group.alerts,
        dominantQuadrant: dominant,
        lat: group.tileCount > 0 ? group.latSum / group.tileCount : 0,
        lon: group.tileCount > 0 ? group.lonSum / group.tileCount : 0,
        featureIds: [...group.featureIds],
      };
    })
    .sort((a, b) => a.rowBand - b.rowBand || a.colBand - b.colBand);
}

function shortStableHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).padStart(6, "0").slice(0, 6);
}

export function makeAlertId(tileId: string, quadrant: QuadrantId): string {
  const clean =
    tileId
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 28) || "tile";
  return `CNP-${clean}-${shortStableHash(tileId)}-${quadrant}`;
}

export function getQuadrantShares(
  counts: Record<QuadrantId, number>
): Array<{ quadrant: QuadrantId; count: number; share: number }> {
  const total = QUADRANT_ORDER.reduce(
    (acc, quadrant) => acc + (counts[quadrant] ?? 0),
    0
  );
  return QUADRANT_ORDER.map((quadrant) => ({
    quadrant,
    count: counts[quadrant] ?? 0,
    share: total > 0 ? (counts[quadrant] ?? 0) / total : 0,
  }));
}

export function heatCategory(
  lossPercent: number
): "emerald" | "amber" | "crimson" {
  if (lossPercent > 35) return "crimson";
  if (lossPercent >= 15) return "amber";
  return "emerald";
}
