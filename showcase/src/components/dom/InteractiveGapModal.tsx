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
  emerald: "#85B294",
  amber: "#D4A359",
  crimson: "#D46A4C",
  cyan: "#8FA3AD",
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
      className="fixed inset-0 z-50 flex justify-end bg-[#11181c]/65 backdrop-blur-sm pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Research Telemetry & Spatial Gap Inspector"
      onClick={closeModal}
    >
      <div
        className="relative flex h-full w-full max-w-2xl flex-col overflow-hidden border-l border-white/15 bg-[#1A2429]/95 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <div className="telemetry-kicker text-[10px] text-[#85B294]">
              {integrity
                ? `// TELEMETRY INSPECTOR • AUDIT ${integrity.workspace_audit.checks_passed}/${integrity.workspace_audit.checks_total}`
                : "// TELEMETRY INSPECTOR • LOCAL INTEGRITY SNAPSHOT"}
            </div>
            <h2 className="display-heading mt-1 text-xl font-extrabold text-[#EEF2F0]">
              EMPIRICAL BENCHMARK &amp; GAP MATRIX
            </h2>
          </div>
          <button
            type="button"
            onClick={closeModal}
            aria-label="Close telemetry drawer"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-[#76857F] transition-colors hover:border-[#D46A4C]/60 hover:text-[#EEF2F0]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex flex-wrap gap-2 border-b border-white/10 px-6 py-3">
          <button
            type="button"
            onClick={() => {
              soundEngine.playTick(1350);
              setActiveTab("benchmark");
            }}
            className={`flex items-center gap-2 border px-3 py-2 font-mono text-[10px] font-bold tracking-[0.14em] transition-colors ${
              activeTab === "benchmark"
                ? "border-[#85B294]/60 bg-[#85B294]/10 text-[#85B294]"
                : "border-white/10 text-[#76857F] hover:text-[#EEF2F0]"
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
                ? "border-[#D46A4C]/60 bg-[#D46A4C]/10 text-[#D46A4C]"
                : "border-white/10 text-[#76857F] hover:text-[#EEF2F0]"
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
                ? "border-[#D4A359]/60 bg-[#D4A359]/10 text-[#D4A359]"
                : "border-white/10 text-[#76857F] hover:text-[#EEF2F0]"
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
                  className="flex flex-wrap items-center justify-between gap-2 border border-[#D4A359]/35 bg-[#D4A359]/[0.05] px-3 py-2 font-mono text-[10px] leading-relaxed text-[#E0C08A]"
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
                    className="border border-[#D4A359]/40 px-2 py-0.5 font-mono text-[8px] font-bold uppercase tracking-[0.1em] text-[#EEF2F0] hover:bg-[#D4A359]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                  >
                    Retry metrics
                  </button>
                </div>
              )}

              {/* Summary Metric Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="hud-glass p-3.5">
                  <div className="font-mono text-[9px] tracking-[0.14em] text-[#76857F]">
                    TEST ACCURACY
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-[#85B294]">
                    {formatPct(displayAccuracy)}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-[#76857F]">
                    n ={" "}
                    {displayNSamples !== null
                      ? displayNSamples.toLocaleString("en-US")
                      : "—"}
                  </div>
                </div>

                <div className="hud-glass p-3.5">
                  <div className="font-mono text-[9px] tracking-[0.14em] text-[#76857F]">
                    MACRO-F1
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-[#EEF2F0]">
                    {formatFixed(displayMacroF1)}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-[#76857F]">
                    {liveMetrics
                      ? `${liveMetrics.classes.length} classes`
                      : "10 classes"}
                  </div>
                </div>

                <div className="hud-glass p-3.5">
                  <div className="font-mono text-[9px] tracking-[0.14em] text-[#76857F]">
                    COHEN&apos;S κ
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-[#EEF2F0]">
                    {formatFixed(displayKappa)}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-[#76857F]">
                    {displayParams !== null
                      ? `${(displayParams / 1e6).toFixed(2)}M params`
                      : "parameters —"}
                  </div>
                </div>

                <div className="hud-glass p-3.5">
                  <div className="font-mono text-[9px] tracking-[0.14em] text-[#76857F]">
                    ECE{" "}
                    {displayTemp !== null
                      ? `(T = ${displayTemp.toFixed(4)})`
                      : "(T —)"}
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-[#D4A359]">
                    {formatFixed(displayEceBefore)} →{" "}
                    <span className="text-[#85B294]">
                      {formatFixed(displayEceAfter)}
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-[#76857F]">
                    NLL {formatFixed(displayNllBefore)} →{" "}
                    {formatFixed(displayNllAfter)}
                  </div>
                </div>
              </div>

              {/* Per-Class F1 Horizontal Bar Chart */}
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="telemetry-kicker text-[11px] font-bold text-[#EEF2F0]">
                    EUROSAT 10-CLASS TEST F1-SCORES (RANGE {f1Range})
                  </h3>
                  <span className="font-mono text-[10px] text-[#76857F]">
                    64×64px • 10m GSD
                  </span>
                </div>

                {displayPerClass.length === 0 ? (
                  <div className="border border-dashed border-white/12 bg-[#11181c]/25 p-4 text-center font-mono text-[10px] leading-relaxed text-[#76857F]">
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
                        className="border border-white/10 bg-[#11181c]/35 p-2.5"
                      >
                        <div className="flex items-center justify-between font-mono text-xs">
                          <div className="flex items-center gap-2">
                            <span
                              className="inline-block h-2 w-2 rounded-full"
                              style={{ backgroundColor: barColor }}
                            />
                            <span className="font-bold text-[#EEF2F0]">
                              {cls.class_name}
                            </span>
                            <span className="text-[10px] text-[#76857F]">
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

                        <div className="mt-2 h-1.5 w-full overflow-hidden bg-white/10">
                          <div
                            className="h-full transition-all duration-500"
                            style={{
                              width: `${Math.max(8, Math.min(100, widthPct))}%`,
                              backgroundColor: barColor,
                            }}
                          />
                        </div>

                        <div className="mt-1.5 flex justify-between font-mono text-[10px] text-[#76857F]">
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
                    <span className="telemetry-kicker text-[10px] text-[#85B294]">
                      3D MONOLITH CORRIDOR FILTER
                    </span>
                    {liveGap && (
                      <div className="mt-1 font-mono text-[10px] text-[#76857F]">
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
                            ? "border-[#85B294] bg-[#85B294]/15 text-[#85B294]"
                            : "border-white/15 text-[#76857F] hover:text-[#EEF2F0]"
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
                    className="cursor-pointer border border-white/12 bg-[#11181c]/40 p-4 transition-colors hover:border-white/30"
                    style={{
                      borderLeftWidth: "3px",
                      borderLeftColor: q.color,
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-mono text-xs font-bold text-[#EEF2F0]">
                        <span style={{ color: q.color }}>{q.id}</span> —{" "}
                        {q.label}
                        {liveGap?.quadrant_counts && (
                          <span className="ml-2 text-[10px] text-[#76857F]">
                            ({liveGap.quadrant_counts[q.id] ?? 0} tiles)
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[10px] text-[#76857F]">
                        DL: <span className="text-[#EEF2F0]">{q.dlLabel}</span>{" "}
                        | GFW:{" "}
                        <span className="text-[#EEF2F0]">{q.gfwLabel}</span>
                      </div>
                    </div>
                    <p className="mt-2 font-mono text-[11px] leading-relaxed text-[#76857F]">
                      {q.description}
                    </p>
                    <p className="mt-1.5 font-mono text-[10px] text-[#85B294]/85">
                      {q.scientificNote}
                    </p>
                  </div>
                ))}
              </div>

              {/* McNemar & Moran's I Diagnostics */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="hud-glass p-4">
                  <div className="telemetry-kicker text-[10px] text-[#D4A359]">
                    MCNEMAR&apos;S PAIRED TEST
                  </div>
                  <div className="mt-2 border border-white/10 bg-[#11181c]/50 px-3 py-2 font-mono text-xs text-[#EEF2F0]">
                    {spatialDiagnostics.mcnemarFormula}
                  </div>
                  <p className="mt-2 font-mono text-[11px] leading-relaxed text-[#76857F]">
                    {spatialDiagnostics.mcnemarDescription}
                  </p>
                </div>

                <div className="hud-glass p-4">
                  <div className="telemetry-kicker text-[10px] text-[#85B294]">
                    MORAN&apos;S I AUTOCORRELATION
                  </div>
                  <div className="mt-2 border border-white/10 bg-[#11181c]/50 px-3 py-2 font-mono text-[11px] text-[#EEF2F0]">
                    {spatialDiagnostics.moransIFormula}
                  </div>
                  <p className="mt-2 font-mono text-[11px] leading-relaxed text-[#76857F]">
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
                    <div className="telemetry-kicker text-[10px] text-[#D4A359]">
                      CALIBRATED PATCH CLASSIFIER
                      {temperatureForLabel !== null
                        ? ` (T = ${temperatureForLabel.toFixed(4)})`
                        : ""}
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-[#76857F]">
                      RUNTIME: <span className="text-[#85B294]">{runtimeMode}</span>
                    </div>
                  </div>
                  <label className="cursor-pointer inline-flex items-center gap-2 border border-[#85B294]/50 bg-[#85B294]/10 px-3 py-2 font-mono text-[10px] font-bold tracking-[0.12em] text-[#85B294] hover:bg-[#85B294]/20">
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
                  <div className="mt-3 border border-[#D46A4C]/50 bg-[#D46A4C]/10 p-2.5 font-mono text-[11px] text-[#D46A4C]">
                    {predictError}
                  </div>
                )}

                {prediction && (
                  <div className="mt-4 border-t border-white/10 pt-3 font-mono text-xs">
                    {isFallbackBackend(prediction.runtime_backend) && (
                      <div
                        role="alert"
                        className="mb-3 border border-[#D4A359]/45 bg-[#D4A359]/[0.07] p-2.5 font-mono text-[10px] leading-relaxed text-[#EAD3AE]"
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
                      <span className="font-bold text-[#85B294]">
                        PREDICTED: {prediction.predicted_class}
                      </span>
                      <span className="text-[#EEF2F0]">
                        CONF: {formatPct(prediction.calibrated_confidence)}
                      </span>
                    </div>
                    <div className="mt-1 text-[10px] text-[#76857F]">
                      P(Forest): {formatPct(prediction.forest_probability)} •
                      P(Anthropogenic):{" "}
                      {formatPct(prediction.anthropogenic_probability)} •
                      Backend: {prediction.runtime_backend}
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {prediction.top3.map((item) => (
                        <div
                          key={item.class_name}
                          className="border border-white/10 bg-[#11181c]/40 p-2 text-[10px]"
                        >
                          <div className="text-[#EEF2F0]">{item.class_name}</div>
                          <div className="text-[#D4A359]">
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
                <h3 className="telemetry-kicker mb-3 text-[11px] font-bold text-[#EEF2F0]">
                  REAL EUROSAT TEST GRAD-CAM ATTRIBUTION (LAYER4[-1].CONV3)
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {gradcamSamples.map((sample) => (
                    <div
                      key={sample.id}
                      className="border border-white/12 bg-[#11181c]/45 p-3"
                    >
                      <div className="flex items-center justify-between font-mono text-[10px]">
                        <span className="font-bold text-[#85B294]">
                          {sample.true_class}
                        </span>
                        <span className="text-[#76857F]">
                          {(sample.calibrated_confidence * 100).toFixed(2)}%
                        </span>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <div>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={sample.original_png_b64}
                            alt={`${sample.true_class} RGB`}
                            className="h-24 w-full object-cover border border-white/10"
                          />
                          <div className="mt-1 font-mono text-[9px] text-[#76857F]">
                            SENTINEL-2 RGB
                          </div>
                        </div>
                        <div>
                          {sample.gradcam_overlay_b64 ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={sample.gradcam_overlay_b64}
                              alt={`${sample.true_class} Grad-CAM`}
                              className="h-24 w-full object-cover border border-white/10"
                            />
                          ) : (
                            <div className="flex h-24 w-full items-center justify-center border border-dashed border-white/12 bg-[#11181c]/35 text-center font-mono text-[8px] leading-relaxed text-[#76857F]">
                              No Grad-CAM overlay returned for this sample.
                            </div>
                          )}
                          <div className="mt-1 font-mono text-[9px] text-[#D4A359]">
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
        <div className="flex items-center justify-between gap-3 border-t border-white/10 px-6 py-3 font-mono text-[10px] text-[#76857F]">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[#85B294]" />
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
