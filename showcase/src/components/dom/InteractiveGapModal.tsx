"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import { Activity, Cpu, Layers, ShieldCheck, Upload, X } from "lucide-react";
import {
  RESEARCH_METRICS,
  type QuadrantFilter,
} from "@/data/researchMetrics";
import {
  describeApiError,
  validateGradcamPayload,
  validateIntegritySummary,
  validateMetrics,
  validatePatchPrediction,
} from "@/lib/validation";
import { sceneStore } from "@/state/sceneStore";
import { soundEngine } from "@/utils/soundEngine";
import type { MetricsSummary } from "@/types/metrics";
import type { IntegritySummary } from "@/types/portal";
import type { GradcamSample, PatchPrediction } from "@/types/prediction";

const SPECTRAL_BAR_COLORS: Record<
  "emerald" | "amber" | "crimson" | "cyan",
  string
> = {
  emerald: "#2D5A43",
  amber: "#A87424",
  crimson: "#B03A2E",
  cyan: "#2D5A43",
};

interface LiveGapPayload {
  n_tiles: number;
  tile_area_ha: number;
  quadrant_counts: Record<string, number>;
  quadrant_area_ha: Record<string, number>;
  mcnemar?: { statistic: number; p_value: number };
  morans_i?: { I: number; p_value: number };
  geojson?: { features?: unknown[] };
}

export default function InteractiveGapModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<
    "benchmark" | "taxonomy" | "inference"
  >("benchmark");
  const [activeQuadrant, setActiveQuadrant] = useState<QuadrantFilter>("ALL");
  const [liveMetrics, setLiveMetrics] = useState<MetricsSummary | null>(null);
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const [metricsAttempt, setMetricsAttempt] = useState(0);
  const [liveGap, setLiveGap] = useState<LiveGapPayload | null>(null);
  const [gradcamSamples, setGradcamSamples] = useState<GradcamSample[]>([]);
  const [integrity, setIntegrity] = useState<IntegritySummary | null>(null);
  const [runtimeMode, setRuntimeMode] = useState<string>("checking...");
  const [healthTemperature, setHealthTemperature] = useState<number | null>(
    null
  );
  const [predicting, setPredicting] = useState(false);
  const [prediction, setPrediction] = useState<PatchPrediction | null>(null);
  const [predictError, setPredictError] = useState<string | null>(null);

  useEffect(() => {
    const handleOpen = (e: Event) => {
      const custom = e as CustomEvent<{ tab?: "benchmark" | "taxonomy" }>;
      if (custom.detail?.tab) {
        setActiveTab(custom.detail.tab);
        sceneStore.metricsModalTab = custom.detail.tab;
      }
      setActiveQuadrant(sceneStore.activeQuadrantFilter);
      sceneStore.metricsModalOpen = true;
      setIsOpen(true);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        sceneStore.metricsModalOpen = false;
        setIsOpen(false);
      }
    };

    window.addEventListener("open-gap-modal", handleOpen);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("open-gap-modal", handleOpen);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    if (!liveMetrics) {
      setMetricsError(null);
      fetch("/api/v1/metrics")
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json() as Promise<unknown>;
        })
        .then((d) => {
          if (cancelled) return;
          const parsed = validateMetrics(d);
          if (parsed) {
            setLiveMetrics(parsed);
            setMetricsError(null);
          } else {
            setMetricsError("The metrics payload has an unexpected format.");
          }
        })
        .catch((error: unknown) => {
          if (!cancelled) setMetricsError(describeApiError(error));
        });
    }

    const qs =
      activeQuadrant !== "ALL"
        ? `?quadrant=${encodeURIComponent(activeQuadrant)}`
        : "";
    fetch(`/api/v1/gap-analysis${qs}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d && d.quadrant_counts) {
          setLiveGap(d as LiveGapPayload);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isOpen, activeQuadrant, liveMetrics, metricsAttempt]);

  useEffect(() => {
    if (!isOpen || integrity) return;
    let cancelled = false;
    fetch("/data/api/integrity_summary.json")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<unknown>;
      })
      .then((d) => {
        if (cancelled) return;
        const parsed = validateIntegritySummary(d);
        if (parsed) setIntegrity(parsed);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, integrity]);

  useEffect(() => {
    if (!isOpen || activeTab !== "inference") return;
    let cancelled = false;
    if (gradcamSamples.length === 0) {
      fetch("/data/api/gradcam_samples.json")
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json() as Promise<unknown>;
        })
        .then((d) => {
          if (cancelled) return;
          const parsed = validateGradcamPayload(d);
          if (parsed) setGradcamSamples(parsed.samples);
        })
        .catch(() => {});
    }
    fetch("/api/health")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<unknown>;
      })
      .then((d) => {
        if (cancelled || !d || typeof d !== "object") return;
        const record = d as Record<string, unknown>;
        if (record.runtime_mode) setRuntimeMode(String(record.runtime_mode));
        if (typeof record.calibration_temperature === "number") {
          setHealthTemperature(record.calibration_temperature);
        }
      })
      .catch(() => {
        if (!cancelled) setRuntimeMode("offline");
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeTab, gradcamSamples.length]);

  const handlePatchUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPredicting(true);
    setPredictError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/v1/predict", {
        method: "POST",
        body: form,
      });
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const detail =
          data && typeof data === "object" && "detail" in data
            ? String((data as { detail: unknown }).detail)
            : `HTTP ${res.status}`;
        setPredictError(`Prediction failed: ${detail}`);
        return;
      }
      const parsed = validatePatchPrediction(data);
      if (!parsed) {
        setPredictError(
          "The prediction API returned data in an unexpected format."
        );
        return;
      }
      setPrediction(parsed);
    } catch {
      setPredictError("Unable to reach /api/v1/predict");
    } finally {
      setPredicting(false);
    }
  };

  const closeModal = () => {
    soundEngine.playTick(1100);
    sceneStore.metricsModalOpen = false;
    setIsOpen(false);
  };

  const selectQuadrantFromModal = (q: QuadrantFilter) => {
    soundEngine.playTick(1480);
    sceneStore.activeQuadrantFilter = q;
    setActiveQuadrant(q);
    window.dispatchEvent(
      new CustomEvent("quadrant-filter-changed", { detail: { quadrant: q } })
    );
  };

  if (!isOpen) return null;

  const { model, gapTaxonomy, spatialDiagnostics } = RESEARCH_METRICS;

  const displayAccuracy = liveMetrics?.accuracy ?? null;
  const displayMacroF1 = liveMetrics?.macro_f1 ?? null;
  const displayKappa = liveMetrics?.cohen_kappa ?? null;
  const displayNSamples = liveMetrics?.n_samples ?? null;
  const displayTemp = liveMetrics?.temperature ?? null;
  const displayEceBefore = liveMetrics?.ece_before ?? null;
  const displayEceAfter = liveMetrics?.ece_after ?? null;
  const displayNllBefore = liveMetrics?.nll_before ?? null;
  const displayNllAfter = liveMetrics?.nll_after ?? null;
  const displayParams = liveMetrics?.total_parameters ?? null;

  const formatFixed = (value: number | null, digits = 4): string =>
    value !== null ? value.toFixed(digits) : "—";
  const formatPct = (value: number | null): string =>
    value !== null ? `${(value * 100).toFixed(2)}%` : "—";

  const metaLookup = new Map(
    model.perClassF1.map((c) => [
      c.className,
      { category: c.category, spectralGroup: c.spectralGroup },
    ])
  );
  const displayPerClass = liveMetrics?.per_class
    ? [...liveMetrics.per_class]
        .sort((a, b) => b.f1 - a.f1)
        .map((c) => ({
          ...c,
          category: metaLookup.get(c.class_name)?.category ?? "Land Cover",
          spectralGroup:
            metaLookup.get(c.class_name)?.spectralGroup ?? ("emerald" as const),
        }))
    : [];
  const f1Values = displayPerClass.map((c) => c.f1);
  const f1Range =
    f1Values.length > 0
      ? `${Math.min(...f1Values).toFixed(4)} – ${Math.max(...f1Values).toFixed(4)}`
      : "unavailable";
  const temperatureForLabel = displayTemp ?? healthTemperature;
  const isFallbackBackend = (backend: string): boolean =>
    backend.toLowerCase().includes("fallback");

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#1a221e]/35 backdrop-blur-sm pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Research Telemetry & Spatial Gap Inspector"
      onClick={closeModal}
    >
      <div
        className="relative flex h-full w-full max-w-2xl flex-col overflow-hidden border-l border-[rgba(28,38,33,0.16)] bg-[#fbfaf7]/95 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-[rgba(28,38,33,0.14)] px-6 py-4">
          <div>
            <div className="telemetry-kicker text-[10px] text-[#2D5A43]">
              {integrity
                ? `// TELEMETRY INSPECTOR • AUDIT ${integrity.workspace_audit.checks_passed}/${integrity.workspace_audit.checks_total}`
                : "// TELEMETRY INSPECTOR • LOCAL INTEGRITY SNAPSHOT"}
            </div>
            <h2 className="display-heading mt-1 text-xl font-extrabold text-[#1A221E]">
              EMPIRICAL BENCHMARK &amp; GAP MATRIX
            </h2>
          </div>
          <button
            type="button"
            onClick={closeModal}
            aria-label="Close telemetry drawer"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[rgba(28,38,33,0.16)] text-[#6F7D76] transition-colors hover:border-[#B03A2E]/60 hover:text-[#1A221E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex flex-wrap gap-2 border-b border-[rgba(28,38,33,0.14)] px-6 py-3">
          <button
            type="button"
            onClick={() => {
              soundEngine.playTick(1350);
              setActiveTab("benchmark");
            }}
            className={`flex items-center gap-2 border px-3 py-2 font-mono text-[10px] font-bold tracking-[0.14em] transition-colors ${
              activeTab === "benchmark"
                ? "border-[#2D5A43]/60 bg-[#2D5A43]/10 text-[#2D5A43]"
                : "border-[rgba(28,38,33,0.14)] text-[#6F7D76] hover:text-[#1A221E]"
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>EUROSAT BENCHMARK</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playTick(1350);
              setActiveTab("taxonomy");
            }}
            className={`flex items-center gap-2 border px-3 py-2 font-mono text-[10px] font-bold tracking-[0.14em] transition-colors ${
              activeTab === "taxonomy"
                ? "border-[#B03A2E]/60 bg-[#B03A2E]/10 text-[#B03A2E]"
                : "border-[rgba(28,38,33,0.14)] text-[#6F7D76] hover:text-[#1A221E]"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Q1–Q4 TAXONOMY</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playTick(1350);
              setActiveTab("inference");
            }}
            className={`flex items-center gap-2 border px-3 py-2 font-mono text-[10px] font-bold tracking-[0.14em] transition-colors ${
              activeTab === "inference"
                ? "border-[#A87424]/60 bg-[#A87424]/10 text-[#A87424]"
                : "border-[rgba(28,38,33,0.14)] text-[#6F7D76] hover:text-[#1A221E]"
            }`}
          >
            <Cpu className="h-3.5 w-3.5" />
            <span>GRAD-CAM &amp; LIVE API</span>
          </button>
        </div>

        {/* Scrollable Drawer Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {activeTab === "benchmark" ? (
            <>
              {metricsError && !liveMetrics && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 border border-[#A87424]/35 bg-[#A87424]/[0.05] px-3 py-2 font-mono text-[10px] leading-relaxed text-[#8A5B14]"
                >
                  <span>
                    Live benchmark metrics unavailable: {metricsError}. Static
                    research numbers are not substituted.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMetricsError(null);
                      setMetricsAttempt((attempt) => attempt + 1);
                    }}
                    className="border border-[#A87424]/40 px-2 py-0.5 font-mono text-[8px] font-bold uppercase tracking-[0.1em] text-[#1A221E] hover:bg-[#A87424]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5A43]"
                  >
                    Retry metrics
                  </button>
                </div>
              )}

              {/* Summary Metric Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="hud-glass p-3.5">
                  <div className="font-mono text-[9px] tracking-[0.14em] text-[#6F7D76]">
                    TEST ACCURACY
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-[#2D5A43]">
                    {formatPct(displayAccuracy)}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-[#6F7D76]">
                    n ={" "}
                    {displayNSamples !== null
                      ? displayNSamples.toLocaleString("en-US")
                      : "—"}
                  </div>
                </div>

                <div className="hud-glass p-3.5">
                  <div className="font-mono text-[9px] tracking-[0.14em] text-[#6F7D76]">
                    MACRO-F1
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-[#1A221E]">
                    {formatFixed(displayMacroF1)}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-[#6F7D76]">
                    {liveMetrics
                      ? `${liveMetrics.classes.length} classes`
                      : "10 classes"}
                  </div>
                </div>

                <div className="hud-glass p-3.5">
                  <div className="font-mono text-[9px] tracking-[0.14em] text-[#6F7D76]">
                    COHEN&apos;S κ
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-[#1A221E]">
                    {formatFixed(displayKappa)}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-[#6F7D76]">
                    {displayParams !== null
                      ? `${(displayParams / 1e6).toFixed(2)}M params`
                      : "parameters —"}
                  </div>
                </div>

                <div className="hud-glass p-3.5">
                  <div className="font-mono text-[9px] tracking-[0.14em] text-[#6F7D76]">
                    ECE{" "}
                    {displayTemp !== null
                      ? `(T = ${displayTemp.toFixed(4)})`
                      : "(T —)"}
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-[#A87424]">
                    {formatFixed(displayEceBefore)} →{" "}
                    <span className="text-[#2D5A43]">
                      {formatFixed(displayEceAfter)}
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-[#6F7D76]">
                    NLL {formatFixed(displayNllBefore)} →{" "}
                    {formatFixed(displayNllAfter)}
                  </div>
                </div>
              </div>

              {/* Per-Class F1 Horizontal Bar Chart */}
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="telemetry-kicker text-[11px] font-bold text-[#1A221E]">
                    EUROSAT 10-CLASS TEST F1-SCORES (RANGE {f1Range})
                  </h3>
                  <span className="font-mono text-[10px] text-[#6F7D76]">
                    64×64px • 10m GSD
                  </span>
                </div>

                {displayPerClass.length === 0 ? (
                  <div className="border border-dashed border-[rgba(28,38,33,0.15)] bg-[#fbfaf7]/80 p-4 text-center font-mono text-[10px] leading-relaxed text-[#6F7D76]">
                    Per-class metrics are unavailable because the live metrics
                    payload did not load. No fallback values are shown.
                  </div>
                ) : (
                <div className="space-y-2.5">
                  {displayPerClass.map((cls) => {
                    const barColor = SPECTRAL_BAR_COLORS[cls.spectralGroup];
                    const widthPct = ((cls.f1 - 0.9) / 0.1) * 100;
                    return (
                      <div
                        key={cls.class_name}
                        className="border border-[rgba(28,38,33,0.14)] bg-[#fbfaf7]/85 p-2.5"
                      >
                        <div className="flex items-center justify-between font-mono text-xs">
                          <div className="flex items-center gap-2">
                            <span
                              className="inline-block h-2 w-2 rounded-full"
                              style={{ backgroundColor: barColor }}
                            />
                            <span className="font-bold text-[#1A221E]">
                              {cls.class_name}
                            </span>
                            <span className="text-[10px] text-[#6F7D76]">
                              [{cls.category}]
                            </span>
                          </div>
                          <span
                            className="font-bold"
                            style={{ color: barColor }}
                          >
                            {cls.f1.toFixed(4)}
                          </span>
                        </div>

                        <div className="mt-2 h-1.5 w-full overflow-hidden bg-[#1a221e]/[0.08]">
                          <div
                            className="h-full transition-all duration-500"
                            style={{
                              width: `${Math.max(8, Math.min(100, widthPct))}%`,
                              backgroundColor: barColor,
                            }}
                          />
                        </div>

                        <div className="mt-1.5 flex justify-between font-mono text-[10px] text-[#6F7D76]">
                          <span>
                            P: {cls.precision.toFixed(4)} • R:{" "}
                            {cls.recall.toFixed(4)}
                          </span>
                          <span>
                            IoU: {cls.iou.toFixed(4)} • n={cls.support}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
                )}
              </div>
            </>
          ) : activeTab === "taxonomy" ? (
            <>
              {/* Interactive Quadrant Highlight Controls */}
              <div className="hud-glass p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="telemetry-kicker text-[10px] text-[#2D5A43]">
                      3D MONOLITH CORRIDOR FILTER
                    </span>
                    {liveGap && (
                      <div className="mt-1 font-mono text-[10px] text-[#6F7D76]">
                        AOI TILES: {liveGap.n_tiles} • GEOJSON FEATURES:{" "}
                        {liveGap.geojson?.features?.length ?? liveGap.n_tiles}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(["ALL", "Q1", "Q2", "Q3", "Q4"] as const).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => selectQuadrantFromModal(q)}
                        className={`border px-2.5 py-1 font-mono text-[10px] font-bold transition-colors ${
                          activeQuadrant === q
                            ? "border-[#2D5A43] bg-[#2D5A43]/15 text-[#2D5A43]"
                            : "border-[rgba(28,38,33,0.16)] text-[#6F7D76] hover:text-[#1A221E]"
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Q1-Q4 Cards */}
              <div className="space-y-3">
                {gapTaxonomy.map((q) => (
                  <div
                    key={q.id}
                    onClick={() => selectQuadrantFromModal(q.id)}
                    className="cursor-pointer border border-[rgba(28,38,33,0.15)] bg-[#fbfaf7]/90 p-4 transition-colors hover:border-[rgba(28,38,33,0.28)]"
                    style={{
                      borderLeftWidth: "3px",
                      borderLeftColor: q.color,
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-mono text-xs font-bold text-[#1A221E]">
                        <span style={{ color: q.color }}>{q.id}</span> —{" "}
                        {q.label}
                        {liveGap?.quadrant_counts && (
                          <span className="ml-2 text-[10px] text-[#6F7D76]">
                            ({liveGap.quadrant_counts[q.id] ?? 0} tiles)
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[10px] text-[#6F7D76]">
                        DL: <span className="text-[#1A221E]">{q.dlLabel}</span>{" "}
                        | GFW:{" "}
                        <span className="text-[#1A221E]">{q.gfwLabel}</span>
                      </div>
                    </div>
                    <p className="mt-2 font-mono text-[11px] leading-relaxed text-[#6F7D76]">
                      {q.description}
                    </p>
                    <p className="mt-1.5 font-mono text-[10px] text-[#2D5A43]/85">
                      {q.scientificNote}
                    </p>
                  </div>
                ))}
              </div>

              {/* McNemar & Moran's I Diagnostics */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="hud-glass p-4">
                  <div className="telemetry-kicker text-[10px] text-[#A87424]">
                    MCNEMAR&apos;S PAIRED TEST
                  </div>
                  <div className="mt-2 border border-[rgba(28,38,33,0.14)] bg-[#fbfaf7]/90 px-3 py-2 font-mono text-xs text-[#1A221E]">
                    {spatialDiagnostics.mcnemarFormula}
                  </div>
                  <p className="mt-2 font-mono text-[11px] leading-relaxed text-[#6F7D76]">
                    {spatialDiagnostics.mcnemarDescription}
                  </p>
                </div>

                <div className="hud-glass p-4">
                  <div className="telemetry-kicker text-[10px] text-[#2D5A43]">
                    MORAN&apos;S I AUTOCORRELATION
                  </div>
                  <div className="mt-2 border border-[rgba(28,38,33,0.14)] bg-[#fbfaf7]/90 px-3 py-2 font-mono text-[11px] text-[#1A221E]">
                    {spatialDiagnostics.moransIFormula}
                  </div>
                  <p className="mt-2 font-mono text-[11px] leading-relaxed text-[#6F7D76]">
                    {spatialDiagnostics.moransIDescription}
                  </p>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Live API Status & Patch Upload */}
              <div className="hud-glass p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="telemetry-kicker text-[10px] text-[#A87424]">
                      CALIBRATED PATCH CLASSIFIER
                      {temperatureForLabel !== null
                        ? ` (T = ${temperatureForLabel.toFixed(4)})`
                        : ""}
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-[#6F7D76]">
                      RUNTIME: <span className="text-[#2D5A43]">{runtimeMode}</span>
                    </div>
                  </div>
                  <label className="cursor-pointer inline-flex items-center gap-2 border border-[#2D5A43]/50 bg-[#2D5A43]/10 px-3 py-2 font-mono text-[10px] font-bold tracking-[0.12em] text-[#2D5A43] hover:bg-[#2D5A43]/20">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{predicting ? "RUNNING..." : "UPLOAD PATCH"}</span>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                      onChange={handlePatchUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {predictError && (
                  <div className="mt-3 border border-[#B03A2E]/50 bg-[#B03A2E]/10 p-2.5 font-mono text-[11px] text-[#B03A2E]">
                    {predictError}
                  </div>
                )}

                {prediction && (
                  <div className="mt-4 border-t border-[rgba(28,38,33,0.14)] pt-3 font-mono text-xs">
                    {isFallbackBackend(prediction.runtime_backend) && (
                      <div
                        role="alert"
                        className="mb-3 border border-[#A87424]/45 bg-[#A87424]/[0.07] p-2.5 font-mono text-[10px] leading-relaxed text-[#EAD3AE]"
                      >
                        <span className="font-bold uppercase tracking-[0.08em]">
                          Demo fallback distribution — not model inference.
                        </span>{" "}
                        No FastAPI backend is configured, so the standalone
                        route generated placeholder probabilities from file
                        bytes. Use the Analyst Lab for labelled fallback
                        handling, or set NEXT_PUBLIC_API_URL for live inference.
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#2D5A43]">
                        PREDICTED: {prediction.predicted_class}
                      </span>
                      <span className="text-[#1A221E]">
                        CONF: {formatPct(prediction.calibrated_confidence)}
                      </span>
                    </div>
                    <div className="mt-1 text-[10px] text-[#6F7D76]">
                      P(Forest): {formatPct(prediction.forest_probability)} •
                      P(Anthropogenic):{" "}
                      {formatPct(prediction.anthropogenic_probability)} •
                      Backend: {prediction.runtime_backend}
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {prediction.top3.map((item) => (
                        <div
                          key={item.class_name}
                          className="border border-[rgba(28,38,33,0.14)] bg-[#fbfaf7]/90 p-2 text-[10px]"
                        >
                          <div className="text-[#1A221E]">{item.class_name}</div>
                          <div className="text-[#A87424]">
                            {(item.probability * 100).toFixed(2)}%
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Precomputed Real EuroSAT Test Grad-CAM Overlays */}
              <div>
                <h3 className="telemetry-kicker mb-3 text-[11px] font-bold text-[#1A221E]">
                  REAL EUROSAT TEST GRAD-CAM ATTRIBUTION (LAYER4[-1].CONV3)
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {gradcamSamples.map((sample) => (
                    <div
                      key={sample.id}
                      className="border border-[rgba(28,38,33,0.15)] bg-[#fbfaf7]/90 p-3"
                    >
                      <div className="flex items-center justify-between font-mono text-[10px]">
                        <span className="font-bold text-[#2D5A43]">
                          {sample.true_class}
                        </span>
                        <span className="text-[#6F7D76]">
                          {(sample.calibrated_confidence * 100).toFixed(2)}%
                        </span>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <div>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={sample.original_png_b64}
                            alt={`${sample.true_class} RGB`}
                            className="h-24 w-full object-cover border border-[rgba(28,38,33,0.14)]"
                          />
                          <div className="mt-1 font-mono text-[9px] text-[#6F7D76]">
                            SENTINEL-2 RGB
                          </div>
                        </div>
                        <div>
                          {sample.gradcam_overlay_b64 ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={sample.gradcam_overlay_b64}
                              alt={`${sample.true_class} Grad-CAM`}
                              className="h-24 w-full object-cover border border-[rgba(28,38,33,0.14)]"
                            />
                          ) : (
                            <div className="flex h-24 w-full items-center justify-center border border-dashed border-[rgba(28,38,33,0.15)] bg-[#fbfaf7]/85 text-center font-mono text-[8px] leading-relaxed text-[#6F7D76]">
                              No Grad-CAM overlay returned for this sample.
                            </div>
                          )}
                          <div className="mt-1 font-mono text-[9px] text-[#A87424]">
                            GRAD-CAM HEATMAP
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[rgba(28,38,33,0.14)] px-6 py-3 font-mono text-[10px] text-[#6F7D76]">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[#2D5A43]" />
            <span>
              {integrity
                ? `${integrity.workspace_audit.checks_passed}/${integrity.workspace_audit.checks_total} AUDIT CHECKS • ${integrity.pytest.passed} PYTEST PASSED • LOCAL SNAPSHOT`
                : "LOCAL INTEGRITY SNAPSHOT UNAVAILABLE"}
            </span>
          </div>
          <span className="shrink-0">ESC TO CLOSE</span>
        </div>
      </div>
    </div>
  );
}
