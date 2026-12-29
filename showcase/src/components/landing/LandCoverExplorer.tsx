"use client";

import { useEffect, useState } from "react";
import ErrorState from "@/components/portal/ErrorState";
import LoadingState from "@/components/portal/LoadingState";
import StatusBadge from "@/components/portal/StatusBadge";
import { RESEARCH_METRICS } from "@/data/researchMetrics";
import type { MetricsSummary } from "@/types/metrics";

interface LandCoverExplorerProps {
  metrics: MetricsSummary | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

const GROUP_COLORS: Record<string, string> = {
  emerald: "#85B294",
  amber: "#D4A359",
  crimson: "#D46A4C",
  cyan: "#8FA3AD",
};

const CLASS_META = new Map(
  RESEARCH_METRICS.model.perClassF1.map((item) => [
    item.className,
    {
      category: item.category,
      color: GROUP_COLORS[item.spectralGroup] ?? "#85B294",
    },
  ])
);

export default function LandCoverExplorer({
  metrics,
  loading,
  error,
  onRetry,
}: LandCoverExplorerProps) {
  const [selectedClass, setSelectedClass] = useState("Forest");

  useEffect(() => {
    if (!metrics) return;
    if (metrics.per_class.some((item) => item.class_name === selectedClass)) {
      return;
    }
    const fallback =
      metrics.per_class.find((item) => item.class_name === "Forest") ??
      metrics.per_class[0] ??
      null;
    setSelectedClass(fallback?.class_name ?? "");
  }, [metrics, selectedClass]);

  const selected =
    metrics?.per_class.find((item) => item.class_name === selectedClass) ??
    metrics?.per_class[0] ??
    null;
  const meta = selected ? CLASS_META.get(selected.class_name) : undefined;
  const color = meta?.color ?? "#85B294";

  const metricRows = selected
    ? [
        { label: "Precision", value: selected.precision },
        { label: "Recall", value: selected.recall },
        { label: "F1", value: selected.f1 },
        { label: "IoU", value: selected.iou },
      ]
    : [];

  return (
    <section
      aria-labelledby="land-cover-explorer-heading"
      className="border border-white/[0.09] bg-[#11181c]/25 p-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="telemetry-kicker text-[9px] text-[#D4A359]">
            LAND-COVER EXPLORER
          </p>
          <h3
            id="land-cover-explorer-heading"
            className="mt-0.5 font-mono text-[11px] font-bold text-[#EEF2F0]"
          >
            EuroSAT 10-class live per-class benchmark
          </h3>
        </div>
        <StatusBadge
          tone={metrics ? "live" : loading ? "muted" : "error"}
          dot={Boolean(metrics)}
        >
          {metrics ? "Live API" : loading ? "Loading" : "Unavailable"}
        </StatusBadge>
      </div>

      <div className="mt-2.5">
        {loading && !metrics ? (
          <LoadingState compact message="Loading per-class metrics..." />
        ) : error && !metrics ? (
          <ErrorState
            compact
            message={`Metrics unavailable: ${error}`}
            onRetry={onRetry}
          />
        ) : metrics && selected ? (
          <>
            <div
              className="flex flex-wrap gap-1"
              role="group"
              aria-label="Select an EuroSAT class"
            >
              {metrics.per_class.map((item) => {
                const itemMeta = CLASS_META.get(item.class_name);
                const itemColor = itemMeta?.color ?? "#85B294";
                const active = selected.class_name === item.class_name;
                return (
                  <button
                    key={item.class_name}
                    type="button"
                    onClick={() => setSelectedClass(item.class_name)}
                    aria-pressed={active}
                    className="border px-2 py-1 font-mono text-[8px] font-bold tracking-[0.02em] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                    style={
                      active
                        ? {
                            borderColor: itemColor,
                            color: itemColor,
                            backgroundColor: `${itemColor}14`,
                          }
                        : {
                            borderColor: "rgba(255,255,255,0.12)",
                            color: "#76857F",
                          }
                    }
                  >
                    {item.class_name}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 border-t border-white/[0.07] pt-2.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  <span className="font-mono text-[11px] font-bold text-[#EEF2F0]">
                    {selected.class_name}
                  </span>
                  <span className="font-mono text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                    {meta?.category ?? "EuroSAT class"}
                  </span>
                </div>
                <span className="font-mono text-[8px] text-[#76857F]">
                  support {selected.support} tiles
                </span>
              </div>

              <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
                {metricRows.map((row) => (
                  <div key={row.label}>
                    <div className="flex items-baseline justify-between gap-2 font-mono text-[8px]">
                      <span className="uppercase tracking-[0.07em] text-[#76857F]">
                        {row.label}
                      </span>
                      <span className="font-bold tabular-nums text-[#EEF2F0]">
                        {row.value.toFixed(4)}
                      </span>
                    </div>
                    <div
                      className="mt-1 h-1.5 w-full bg-white/[0.07]"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full transition-[width] duration-300 motion-reduce:transition-none"
                        style={{
                          width: `${Math.max(2, Math.min(100, row.value * 100))}%`,
                          backgroundColor: color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <p className="mt-2 font-mono text-[7.5px] leading-relaxed text-[#76857F]">
              Live values from{" "}
              <code className="text-[#C2D5C9]">/api/v1/metrics</code> per_class
              on the test split. Category labels and colors come from the
              static research taxonomy; no metric is estimated.
            </p>
          </>
        ) : (
          <p className="font-mono text-[9px] leading-relaxed text-[#76857F]">
            The metrics payload has no per-class rows. No class values are
            shown.
          </p>
        )}
      </div>
    </section>
  );
}
