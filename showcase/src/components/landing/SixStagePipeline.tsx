import {
  formatNumber,
  formatPercent,
} from "@/lib/portalData";
import type { GapSummary } from "@/types/gapAnalysis";
import type { MetricsSummary } from "@/types/metrics";
import type { IntegritySummary } from "@/types/portal";

interface SixStagePipelineProps {
  metrics: MetricsSummary | null;
  gap: GapSummary | null;
  integrity: IntegritySummary | null;
  loading: boolean;
}

interface Stage {
  id: string;
  title: string;
  result: string;
  detail: string;
  source: "LIVE API" | "STATIC SNAPSHOT" | "UNAVAILABLE" | "LOADING";
}

const SOURCE_CLASSES: Record<Stage["source"], string> = {
  "LIVE API": "text-[#4A5751]",
  "STATIC SNAPSHOT": "text-[#4A5751]",
  UNAVAILABLE: "text-[#6F7D76]",
  LOADING: "text-[#6F7D76]",
};

export default function SixStagePipeline({
  metrics,
  gap,
  integrity,
  loading,
}: SixStagePipelineProps) {
  const stages: Stage[] = [
    {
      id: "01",
      title: "INGEST",
      result: metrics
        ? `${formatNumber(metrics.dataset.total_patches)} patches`
        : loading
          ? "Loading..."
          : "Unavailable",
      detail: metrics
        ? `${metrics.dataset.patch_pixels}px tiles · ${metrics.dataset.gsd_meters} m GSD · deterministic splits`
        : "Live metrics payload unavailable.",
      source: metrics ? "LIVE API" : loading ? "LOADING" : "UNAVAILABLE",
    },
    {
      id: "02",
      title: "CALIBRATE",
      result: metrics
        ? `T = ${metrics.temperature.toFixed(4)}`
        : loading
          ? "Loading..."
          : "Unavailable",
      detail: metrics
        ? `ECE ${metrics.ece_before.toFixed(4)} → ${metrics.ece_after.toFixed(4)} · NLL ${metrics.nll_before.toFixed(4)} → ${metrics.nll_after.toFixed(4)}`
        : "Dataset calibration metrics unavailable.",
      source: metrics ? "LIVE API" : loading ? "LOADING" : "UNAVAILABLE",
    },
    {
      id: "03",
      title: "CLASSIFY",
      result: metrics
        ? `Accuracy ${formatPercent(metrics.accuracy)}`
        : loading
          ? "Loading..."
          : "Unavailable",
      detail: metrics
        ? `Macro-F1 ${metrics.macro_f1.toFixed(4)} · κ ${metrics.cohen_kappa.toFixed(4)} · ${metrics.classes.length} classes`
        : "Live benchmark metrics unavailable.",
      source: metrics ? "LIVE API" : loading ? "LOADING" : "UNAVAILABLE",
    },
    {
      id: "04",
      title: "DIFFERENCE",
      result: gap
        ? `${gap.n_tiles} tiles`
        : loading
          ? "Loading..."
          : "Unavailable",
      detail: gap
        ? `T1 ${gap.aoi.t1_year} → T2 ${gap.aoi.t2_year} · Q1 ${gap.quadrant_counts.Q1} / Q2 ${gap.quadrant_counts.Q2} / Q3 ${gap.quadrant_counts.Q3}`
        : "Gap analysis payload unavailable.",
      source: gap ? "LIVE API" : loading ? "LOADING" : "UNAVAILABLE",
    },
    {
      id: "05",
      title: "BENCHMARK",
      result: gap
        ? `Agreement ${formatPercent(gap.metrics.agreement_rate)}`
        : loading
          ? "Loading..."
          : "Unavailable",
      detail: gap
        ? `McNemar p = ${gap.mcnemar.p_value.toFixed(4)} · Moran's I ${
            gap.morans_i ? gap.morans_i.I.toFixed(4) : "not available"
          }`
        : "GFW comparison payload unavailable.",
      source: gap ? "LIVE API" : loading ? "LOADING" : "UNAVAILABLE",
    },
    {
      id: "06",
      title: "AUDIT",
      result: integrity
        ? `${integrity.workspace_audit.checks_passed}/${integrity.workspace_audit.checks_total} ${integrity.workspace_audit.status}`
        : loading
          ? "Loading..."
          : "Unavailable",
      detail: integrity
        ? `${formatNumber(integrity.pytest.passed)} pytest passed · ${integrity.onnx_parity.n_parity_samples}-sample ONNX parity`
        : "Local integrity snapshot unavailable.",
      source: integrity
        ? "STATIC SNAPSHOT"
        : loading
          ? "LOADING"
          : "UNAVAILABLE",
    },
  ];

  return (
    <section aria-labelledby="landing-pipeline-heading">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p
          id="landing-pipeline-heading"
          className="telemetry-kicker text-[10px] text-[#2D5A43]"
        >
          SIX-STAGE PIPELINE
        </p>
        <span className="font-mono text-[8px] uppercase tracking-[0.1em] text-[#6F7D76]">
          {loading
            ? "Loading live artifacts..."
            : "LIVE API + STATIC INTEGRITY SNAPSHOT"}
        </span>
      </div>
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {stages.map((stage, index) => (
          <li
            key={stage.id}
            className="relative flex min-w-0 flex-col border border-[rgba(28,38,33,0.14)] bg-[#fbfaf7]/85 p-2.5"
          >
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#2D5A43]/50 to-transparent"
            />
            <div className="flex items-center justify-between gap-1">
              <span className="font-mono text-[8px] font-bold text-[#6F7D76]">
                {stage.id}
              </span>
              {index < stages.length - 1 && (
                <span
                  aria-hidden="true"
                  className="hidden font-mono text-[8px] text-[#6F7D76] lg:inline"
                >
                  →
                </span>
              )}
            </div>
            <h3 className="mt-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-[#1A221E]">
              {stage.title}
            </h3>
            <p className="mt-1 break-words font-mono text-[8.5px] font-bold leading-snug text-[#4A5751]">
              {stage.result}
            </p>
            <p className="mt-1 break-words font-mono text-[7.5px] leading-snug text-[#6F7D76]">
              {stage.detail}
            </p>
            <span
              className={`mt-1.5 block font-mono text-[7px] font-bold uppercase tracking-[0.1em] ${SOURCE_CLASSES[stage.source]}`}
            >
              {stage.source}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
