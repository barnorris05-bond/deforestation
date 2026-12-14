"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import { Activity, Cpu, Layers, ShieldCheck, Upload, X } from "lucide-react";
import {
  RESEARCH_METRICS,
  type QuadrantFilter,
} from "@/data/researchMetrics";
import { sceneStore } from "@/state/sceneStore";
import { soundEngine } from "@/utils/soundEngine";

const SPECTRAL_BAR_COLORS: Record<
  "emerald" | "amber" | "crimson" | "cyan",
  string
> = {
  emerald: "#00FF88",
  amber: "#FFB020",
  crimson: "#FF2A3C",
  cyan: "#38BDF8",
};

interface GradcamSampleItem {
  id: string;
  filename: string;
  true_class: string;
  predicted_class: string;
  calibrated_confidence: number;
  original_png_b64: string;
  gradcam_overlay_b64: string;
}

interface PatchPredictionResult {
  predicted_class: string;
  calibrated_confidence: number;
  forest_probability: number;
  anthropogenic_probability: number;
  runtime_backend: string;
  temperature: number;
  top3: Array<{ class_name: string; probability: number }>;
  gradcam_overlay_b64?: string | null;
}

interface LiveMetricsPayload {
  accuracy: number;
  macro_f1: number;
  cohen_kappa: number;
  n_samples: number;
  temperature: number;
  ece_before: number;
  ece_after: number;
  nll_before: number;
  nll_after: number;
  per_class: Array<{
    class_name: string;
    precision: number;
    recall: number;
    f1: number;
    iou: number;
    support: number;
  }>;
}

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
  const [liveMetrics, setLiveMetrics] = useState<LiveMetricsPayload | null>(
    null
  );
  const [liveGap, setLiveGap] = useState<LiveGapPayload | null>(null);
  const [gradcamSamples, setGradcamSamples] = useState<GradcamSampleItem[]>([]);
  const [runtimeMode, setRuntimeMode] = useState<string>("checking...");
  const [predicting, setPredicting] = useState(false);
  const [prediction, setPrediction] = useState<PatchPredictionResult | null>(
    null
  );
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
      fetch("/api/v1/metrics")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!cancelled && d && typeof d.accuracy === "number") {
            setLiveMetrics(d as LiveMetricsPayload);
          }
        })
        .catch(() => {});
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
  }, [isOpen, activeQuadrant, liveMetrics]);

  useEffect(() => {
    if (!isOpen || activeTab !== "inference") return;
    if (gradcamSamples.length === 0) {
      fetch("/data/api/gradcam_samples.json")
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d?.samples)) {
            setGradcamSamples(d.samples);
          }
        })
        .catch(() => {});
    }
    fetch("/api/health")
      .then((r) => r.json())
      .then((d) => {
        if (d?.runtime_mode) setRuntimeMode(String(d.runtime_mode));
      })
      .catch(() => setRuntimeMode("offline"));
  }, [isOpen, activeTab, gradcamSamples.length]);

  const handlePatchUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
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
      const data = await res.json();
      if (!res.ok) {
        setPredictError(data?.detail || "Prediction failed");
      } else {
        setPrediction(data as PatchPredictionResult);
      }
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

  const { model, dataset, gapTaxonomy, spatialDiagnostics, verification } =
    RESEARCH_METRICS;

  const displayAccuracy = liveMetrics?.accuracy ?? model.testAccuracy;
  const displayMacroF1 = liveMetrics?.macro_f1 ?? model.testMacroF1;
  const displayKappa = liveMetrics?.cohen_kappa ?? model.cohensKappa;
  const displayNSamples = liveMetrics?.n_samples ?? dataset.splits.test;
  const displayTemp = liveMetrics?.temperature ?? model.calibration.optimalTemperature;
  const displayEceBefore = liveMetrics?.ece_before ?? model.calibration.eceBefore;
  const displayEceAfter = liveMetrics?.ece_after ?? model.calibration.eceAfter;
  const displayNllBefore = liveMetrics?.nll_before ?? model.calibration.nllBefore;
  const displayNllAfter = liveMetrics?.nll_after ?? model.calibration.nllAfter;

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
    : model.perClassF1.map((c) => ({
        class_name: c.className,
        precision: c.precision,
        recall: c.recall,
        f1: c.f1,
        iou: c.iou,
        support: c.support,
        category: c.category,
        spectralGroup: c.spectralGroup,
      }));

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Research Telemetry & Spatial Gap Inspector"
      onClick={closeModal}
    >
      <div
        className="relative flex h-full w-full max-w-2xl flex-col overflow-hidden border-l border-white/15 bg-[#050908]/95 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <div className="telemetry-kicker text-[10px] text-[#00FF88]">
              {"// TELEMETRY INSPECTOR • AUDIT " + verification.auditChecksPassed}
            </div>
            <h2 className="display-heading mt-1 text-xl font-extrabold text-[#F5F5F7]">
              EMPIRICAL BENCHMARK &amp; GAP MATRIX
            </h2>
          </div>
          <button
            type="button"
            onClick={closeModal}
            aria-label="Close telemetry drawer"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-[#8A938E] transition-colors hover:border-[#FF2A3C]/60 hover:text-[#F5F5F7]"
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
                ? "border-[#00FF88]/60 bg-[#00FF88]/10 text-[#00FF88]"
                : "border-white/10 text-[#8A938E] hover:text-[#F5F5F7]"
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
                ? "border-[#FF2A3C]/60 bg-[#FF2A3C]/10 text-[#FF2A3C]"
                : "border-white/10 text-[#8A938E] hover:text-[#F5F5F7]"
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
                ? "border-[#FFB020]/60 bg-[#FFB020]/10 text-[#FFB020]"
                : "border-white/10 text-[#8A938E] hover:text-[#F5F5F7]"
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
              {/* Summary Metric Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="hud-glass p-3.5">
                  <div className="font-mono text-[9px] tracking-[0.14em] text-[#8A938E]">
                    TEST ACCURACY
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-[#00FF88]">
                    {(displayAccuracy * 100).toFixed(2)}%
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-[#8A938E]">
                    n = {displayNSamples.toLocaleString()}
                  </div>
                </div>

                <div className="hud-glass p-3.5">
                  <div className="font-mono text-[9px] tracking-[0.14em] text-[#8A938E]">
                    MACRO-F1
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-[#F5F5F7]">
                    {displayMacroF1.toFixed(4)}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-[#8A938E]">
                    10 classes
                  </div>
                </div>

                <div className="hud-glass p-3.5">
                  <div className="font-mono text-[9px] tracking-[0.14em] text-[#8A938E]">
                    COHEN&apos;S κ
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-[#F5F5F7]">
                    {displayKappa.toFixed(4)}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-[#8A938E]">
                    24.56M params
                  </div>
                </div>

                <div className="hud-glass p-3.5">
                  <div className="font-mono text-[9px] tracking-[0.14em] text-[#8A938E]">
                    ECE (T = {displayTemp.toFixed(4)})
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-[#FFB020]">
                    {displayEceBefore.toFixed(4)} →{" "}
                    <span className="text-[#00FF88]">
                      {displayEceAfter.toFixed(4)}
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-[#8A938E]">
                    NLL {displayNllBefore.toFixed(4)} →{" "}
                    {displayNllAfter.toFixed(4)}
                  </div>
                </div>
              </div>

              {/* Per-Class F1 Horizontal Bar Chart */}
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="telemetry-kicker text-[11px] font-bold text-[#F5F5F7]">
                    EUROSAT 10-CLASS TEST F1-SCORES (RANGE 0.9487 – 0.9933)
                  </h3>
                  <span className="font-mono text-[10px] text-[#8A938E]">
                    64×64px • 10m GSD
                  </span>
                </div>

                <div className="space-y-2.5">
                  {displayPerClass.map((cls) => {
                    const barColor = SPECTRAL_BAR_COLORS[cls.spectralGroup];
                    const widthPct = ((cls.f1 - 0.9) / 0.1) * 100;
                    return (
                      <div
                        key={cls.class_name}
                        className="border border-white/10 bg-black/35 p-2.5"
                      >
                        <div className="flex items-center justify-between font-mono text-xs">
                          <div className="flex items-center gap-2">
                            <span
                              className="inline-block h-2 w-2 rounded-full"
                              style={{ backgroundColor: barColor }}
                            />
                            <span className="font-bold text-[#F5F5F7]">
                              {cls.class_name}
                            </span>
                            <span className="text-[10px] text-[#8A938E]">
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

                        <div className="mt-1.5 flex justify-between font-mono text-[10px] text-[#8A938E]">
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
              </div>
            </>
          ) : activeTab === "taxonomy" ? (
            <>
              {/* Interactive Quadrant Highlight Controls */}
              <div className="hud-glass p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="telemetry-kicker text-[10px] text-[#00FF88]">
                      3D MONOLITH CORRIDOR FILTER
                    </span>
                    {liveGap && (
                      <div className="mt-1 font-mono text-[10px] text-[#8A938E]">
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
                            ? "border-[#00FF88] bg-[#00FF88]/15 text-[#00FF88]"
                            : "border-white/15 text-[#8A938E] hover:text-[#F5F5F7]"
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
                    className="cursor-pointer border border-white/12 bg-black/40 p-4 transition-colors hover:border-white/30"
                    style={{
                      borderLeftWidth: "3px",
                      borderLeftColor: q.color,
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-mono text-xs font-bold text-[#F5F5F7]">
                        <span style={{ color: q.color }}>{q.id}</span> —{" "}
                        {q.label}
                        {liveGap?.quadrant_counts && (
                          <span className="ml-2 text-[10px] text-[#8A938E]">
                            ({liveGap.quadrant_counts[q.id] ?? 0} tiles)
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[10px] text-[#8A938E]">
                        DL: <span className="text-[#F5F5F7]">{q.dlLabel}</span>{" "}
                        | GFW:{" "}
                        <span className="text-[#F5F5F7]">{q.gfwLabel}</span>
                      </div>
                    </div>
                    <p className="mt-2 font-mono text-[11px] leading-relaxed text-[#8A938E]">
                      {q.description}
                    </p>
                    <p className="mt-1.5 font-mono text-[10px] text-[#00FF88]/85">
                      {q.scientificNote}
                    </p>
                  </div>
                ))}
              </div>

              {/* McNemar & Moran's I Diagnostics */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="hud-glass p-4">
                  <div className="telemetry-kicker text-[10px] text-[#FFB020]">
                    MCNEMAR&apos;S PAIRED TEST
                  </div>
                  <div className="mt-2 border border-white/10 bg-black/50 px-3 py-2 font-mono text-xs text-[#F5F5F7]">
                    {spatialDiagnostics.mcnemarFormula}
                  </div>
                  <p className="mt-2 font-mono text-[11px] leading-relaxed text-[#8A938E]">
                    {spatialDiagnostics.mcnemarDescription}
                  </p>
                </div>

                <div className="hud-glass p-4">
                  <div className="telemetry-kicker text-[10px] text-[#00FF88]">
                    MORAN&apos;S I AUTOCORRELATION
                  </div>
                  <div className="mt-2 border border-white/10 bg-black/50 px-3 py-2 font-mono text-[11px] text-[#F5F5F7]">
                    {spatialDiagnostics.moransIFormula}
                  </div>
                  <p className="mt-2 font-mono text-[11px] leading-relaxed text-[#8A938E]">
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
                    <div className="telemetry-kicker text-[10px] text-[#FFB020]">
                      CALIBRATED PATCH CLASSIFIER (T = 0.5794)
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-[#8A938E]">
                      RUNTIME: <span className="text-[#00FF88]">{runtimeMode}</span>
                    </div>
                  </div>
                  <label className="cursor-pointer inline-flex items-center gap-2 border border-[#00FF88]/50 bg-[#00FF88]/10 px-3 py-2 font-mono text-[10px] font-bold tracking-[0.12em] text-[#00FF88] hover:bg-[#00FF88]/20">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{predicting ? "RUNNING..." : "UPLOAD PATCH"}</span>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.tif,.tiff"
                      onChange={handlePatchUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {predictError && (
                  <div className="mt-3 border border-[#FF2A3C]/50 bg-[#FF2A3C]/10 p-2.5 font-mono text-[11px] text-[#FF2A3C]">
                    {predictError}
                  </div>
                )}

                {prediction && (
                  <div className="mt-4 border-t border-white/10 pt-3 font-mono text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#00FF88]">
                        PREDICTED: {prediction.predicted_class}
                      </span>
                      <span className="text-[#F5F5F7]">
                        CONF: {(prediction.calibrated_confidence * 100).toFixed(2)}%
                      </span>
                    </div>
                    <div className="mt-1 text-[10px] text-[#8A938E]">
                      P(Forest): {(prediction.forest_probability * 100).toFixed(2)}% •
                      P(Anthropogenic):{" "}
                      {(prediction.anthropogenic_probability * 100).toFixed(2)}% •
                      Backend: {prediction.runtime_backend}
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {prediction.top3.map((item) => (
                        <div
                          key={item.class_name}
                          className="border border-white/10 bg-black/40 p-2 text-[10px]"
                        >
                          <div className="text-[#F5F5F7]">{item.class_name}</div>
                          <div className="text-[#FFB020]">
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
                <h3 className="telemetry-kicker mb-3 text-[11px] font-bold text-[#F5F5F7]">
                  REAL EUROSAT TEST GRAD-CAM ATTRIBUTION (LAYER4[-1].CONV3)
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {gradcamSamples.map((sample) => (
                    <div
                      key={sample.id}
                      className="border border-white/12 bg-black/45 p-3"
                    >
                      <div className="flex items-center justify-between font-mono text-[10px]">
                        <span className="font-bold text-[#00FF88]">
                          {sample.true_class}
                        </span>
                        <span className="text-[#8A938E]">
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
                          <div className="mt-1 font-mono text-[9px] text-[#8A938E]">
                            SENTINEL-2 RGB
                          </div>
                        </div>
                        <div>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={sample.gradcam_overlay_b64}
                            alt={`${sample.true_class} Grad-CAM`}
                            className="h-24 w-full object-cover border border-white/10"
                          />
                          <div className="mt-1 font-mono text-[9px] text-[#FFB020]">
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
        <div className="flex items-center justify-between border-t border-white/10 px-6 py-3 font-mono text-[10px] text-[#8A938E]">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[#00FF88]" />
            <span>
              {verification.totalTestsPassed}/{verification.totalTestsPassed}{" "}
              TESTS PASS • &lt;{verification.peakRamGB} GB STREAMING RAM
            </span>
          </div>
          <span>ESC TO CLOSE</span>
        </div>
      </div>
    </div>
  );
}
