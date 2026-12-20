import type { GapSummary } from "@/types/gapAnalysis";
import type { MetricsSummary } from "@/types/metrics";
import type { IntegritySummary } from "@/types/portal";

export const AUDIT_EXPORT_VERSION = "1.0.0";

export interface AuditReport {
  export_version: string;
  generated_at: string;
  project_identifier: string;
  model_identifier: string;
  model_version_or_checkpoint: string;
  evaluation_metrics: {
    split: string;
    accuracy: number;
    macro_f1: number;
    micro_f1: number;
    cohen_kappa: number;
    n_samples: number;
    total_parameters: number;
    artifact_generated_at: string;
  };
  calibration: {
    temperature: number;
    ece_before: number;
    ece_after: number;
    nll_before: number;
    nll_after: number;
    n_bins: number;
    artifact_generated_at: string;
  };
  class_performance: MetricsSummary["per_class"];
  confusion_matrix: {
    classes: string[];
    counts: number[][];
    row_normalized: number[][];
  };
  dataset_splits: {
    name: string;
    total_patches: number;
    train: number;
    val: number;
    test: number;
    patch_pixels: number;
    gsd_meters: number;
    tile_area_hectares: number;
  };
  gap_analysis: {
    available: boolean;
    artifact_generated_at: string | null;
    aoi: GapSummary["aoi"] | null;
    n_tiles: number | null;
    tile_area_ha: number | null;
    quadrant_counts: GapSummary["quadrant_counts"] | null;
    quadrant_area_ha: GapSummary["quadrant_area_ha"] | null;
    mcnemar: GapSummary["mcnemar"] | null;
    morans_i: GapSummary["morans_i"] | null;
    agreement_rate: number | null;
  };
  integrity_checks: {
    available: boolean;
    artifact_generated_at: string | null;
    verification_scope: string | null;
    workspace_audit: IntegritySummary["workspace_audit"] | null;
    pytest: IntegritySummary["pytest"] | null;
    split_integrity: IntegritySummary["splits"] | null;
    onnx_parity: IntegritySummary["onnx_parity"] | null;
    checkpoint: IntegritySummary["checkpoint"] | null;
  };
  data_sources: Array<{
    name: string;
    location: string;
    kind: "live-api" | "static-artifact" | "unavailable";
    generated_at: string | null;
  }>;
  limitations: string[];
}

interface BuildAuditReportInput {
  metrics: MetricsSummary;
  gap: GapSummary | null;
  integrity: IntegritySummary | null;
}

export function buildAuditReport({
  metrics,
  gap,
  integrity,
}: BuildAuditReportInput): AuditReport {
  const checkpointVerified = integrity?.checkpoint.status === "verified";
  const modelVersion = checkpointVerified
    ? `${integrity.checkpoint.filename} + calibrated ONNX (public/models/resnet50_eurosat_calibrated.onnx)`
    : `${metrics.architecture} — ONNX calibration wrapper in public/models`;

  return {
    export_version: AUDIT_EXPORT_VERSION,
    generated_at: new Date().toISOString(),
    project_identifier: "canopy-gfw-gap-intelligence",
    model_identifier: metrics.architecture,
    model_version_or_checkpoint: modelVersion,
    evaluation_metrics: {
      split: metrics.split,
      accuracy: metrics.accuracy,
      macro_f1: metrics.macro_f1,
      micro_f1: metrics.micro_f1,
      cohen_kappa: metrics.cohen_kappa,
      n_samples: metrics.n_samples,
      total_parameters: metrics.total_parameters,
      artifact_generated_at: metrics.generated_at,
    },
    calibration: {
      temperature: metrics.temperature,
      ece_before: metrics.ece_before,
      ece_after: metrics.ece_after,
      nll_before: metrics.nll_before,
      nll_after: metrics.nll_after,
      n_bins: metrics.n_bins,
      artifact_generated_at: metrics.generated_at,
    },
    class_performance: metrics.per_class.map((item) => ({ ...item })),
    confusion_matrix: {
      classes: [...metrics.classes],
      counts: metrics.confusion_matrix.map((row) => [...row]),
      row_normalized: metrics.normalized_confusion_matrix.map((row) => [
        ...row,
      ]),
    },
    dataset_splits: {
      name: metrics.dataset.name,
      total_patches: metrics.dataset.total_patches,
      train: metrics.dataset.splits.train,
      val: metrics.dataset.splits.val,
      test: metrics.dataset.splits.test,
      patch_pixels: metrics.dataset.patch_pixels,
      gsd_meters: metrics.dataset.gsd_meters,
      tile_area_hectares: metrics.dataset.tile_area_hectares,
    },
    gap_analysis: gap
      ? {
          available: true,
          artifact_generated_at: gap.generated_at,
          aoi: gap.aoi,
          n_tiles: gap.n_tiles,
          tile_area_ha: gap.tile_area_ha,
          quadrant_counts: gap.quadrant_counts,
          quadrant_area_ha: gap.quadrant_area_ha,
          mcnemar: gap.mcnemar,
          morans_i: gap.morans_i ?? null,
          agreement_rate: gap.metrics.agreement_rate,
        }
      : {
          available: false,
          artifact_generated_at: null,
          aoi: null,
          n_tiles: null,
          tile_area_ha: null,
          quadrant_counts: null,
          quadrant_area_ha: null,
          mcnemar: null,
          morans_i: null,
          agreement_rate: null,
        },
    integrity_checks: integrity
      ? {
          available: true,
          artifact_generated_at: integrity.generated_at,
          verification_scope: integrity.verification_scope,
          workspace_audit: integrity.workspace_audit,
          pytest: integrity.pytest,
          split_integrity: integrity.splits,
          onnx_parity: integrity.onnx_parity,
          checkpoint: integrity.checkpoint,
        }
      : {
          available: false,
          artifact_generated_at: null,
          verification_scope: null,
          workspace_audit: null,
          pytest: null,
          split_integrity: null,
          onnx_parity: null,
          checkpoint: null,
        },
    data_sources: [
      {
        name: "metrics_summary.json",
        location: "/api/v1/metrics",
        kind: "live-api",
        generated_at: metrics.generated_at,
      },
      {
        name: "gap_analysis_summary.json",
        location: "/api/v1/gap-analysis",
        kind: gap ? "live-api" : "unavailable",
        generated_at: gap?.generated_at ?? null,
      },
      {
        name: "integrity_summary.json",
        location: "/data/api/integrity_summary.json",
        kind: integrity ? "static-artifact" : "unavailable",
        generated_at: integrity?.generated_at ?? null,
      },
    ],
    limitations: [
      "Portal authentication is a frontend demonstration. It is not access control and must not protect real data.",
      "Alerts, verdicts and sessions live in browser localStorage. They are local to one browser profile and are not a shared server database.",
      "The available metrics payload has ECE and temperature values but no reliability-bin curve data.",
      "The available prediction payloads do not expose raw logits, so a raw T=1.0 probability curve cannot be reconstructed from them.",
      "The gap sample has 225 tiles and no NDVI delta field or named sub-basin labels. Regions shown in the portal are coordinate sectors of the tile grid.",
      "The public gap artifacts come from the project's sample run. They are not a global forest-loss estimate.",
      "Standalone Vercel fallback predictions are labelled demo distributions, not model inference. Live inference needs NEXT_PUBLIC_API_URL to point to the FastAPI backend.",
      "Audit, pytest and ONNX parity values are captured local verification results. Opening this report does not rerun them.",
    ],
  };
}

export function serializeAuditReport(report: AuditReport): string {
  return JSON.stringify(report, null, 2);
}

export function downloadAuditReport(report: AuditReport): void {
  if (typeof window === "undefined") return;
  const json = serializeAuditReport(report);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `canopy-gfw-audit-${report.generated_at.slice(0, 10)}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildPerClassMetricsCsv(metrics: MetricsSummary): string {
  const header = [
    "label",
    "class_name",
    "precision",
    "recall",
    "f1",
    "iou",
    "support",
    "split",
    "temperature",
    "artifact_generated_at",
  ].join(",");
  const rows = metrics.per_class.map((row) =>
    [
      row.label,
      `"${row.class_name.replace(/"/g, '""')}"`,
      row.precision.toFixed(6),
      row.recall.toFixed(6),
      row.f1.toFixed(6),
      row.iou.toFixed(6),
      row.support,
      metrics.split,
      metrics.temperature.toFixed(6),
      metrics.generated_at,
    ].join(",")
  );
  return [header, ...rows].join("\n");
}

export function downloadPerClassMetricsCsv(metrics: MetricsSummary): void {
  if (typeof window === "undefined") return;
  const csv = buildPerClassMetricsCsv(metrics);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `canopy-gfw-class-metrics-${metrics.split}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
