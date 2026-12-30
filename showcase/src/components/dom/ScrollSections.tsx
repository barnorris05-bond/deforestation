"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Database,
  GitBranch,
  RotateCw,
} from "lucide-react";
import LandCoverExplorer from "@/components/landing/LandCoverExplorer";
import PortalRoleGrid from "@/components/landing/PortalRoleGrid";
import SixStagePipeline from "@/components/landing/SixStagePipeline";
import TextScramble from "@/components/dom/TextScramble";
import {
  RESEARCH_METRICS,
  type QuadrantFilter,
} from "@/data/researchMetrics";
import { getJson } from "@/lib/apiClient";
import {
  DOCUMENTATION_URL,
  REPOSITORY_URL,
  formatNumber,
  formatPercent,
} from "@/lib/portalData";
import {
  describeApiError,
  validateGapSummary,
  validateIntegritySummary,
  validateMetrics,
} from "@/lib/validation";
import { sceneStore } from "@/state/sceneStore";
import { clamp } from "@/utils/math";
import { soundEngine } from "@/utils/soundEngine";
import type { GapSummary } from "@/types/gapAnalysis";
import type { MetricsSummary } from "@/types/metrics";
import type { IntegritySummary } from "@/types/portal";

const QUADRANT_FILTERS: Array<{
  id: QuadrantFilter;
  label: string;
  accent: string;
}> = [
  { id: "ALL", label: "ALL QUADRANTS", accent: "#1A221E" },
  { id: "Q1", label: "Q1 CONFIRMED LOSS", accent: "#B03A2E" },
  { id: "Q2", label: "Q2 OMISSION GAP", accent: "#B03A2E" },
  { id: "Q3", label: "Q3 EARLY COMMISSION", accent: "#A87424" },
  { id: "Q4", label: "Q4 INTACT CANOPY", accent: "#2D5A43" },
];

function CornerBrackets() {
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-2 w-2 border-l border-t border-[rgba(28,38,33,0.28)]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-0 h-2 w-2 border-r border-t border-[rgba(28,38,33,0.28)]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 h-2 w-2 border-b border-l border-[rgba(28,38,33,0.28)]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 h-2 w-2 border-b border-r border-[rgba(28,38,33,0.28)]"
      />
    </>
  );
}

function windowOpacity(p: number, start: number, end: number): number {
  const fade = 0.045;
  if (p < start - fade || p > end + fade) return 0;
  if (p < start) return clamp((p - (start - fade)) / fade, 0, 1);
  if (p > end) return clamp((end + fade - p) / fade, 0, 1);
  return 1;
}

export default function ScrollSections() {
  const actRefs = useRef<Array<HTMLDivElement | null>>([]);
  const requestIdRef = useRef(0);
  const [selectedFilter, setSelectedFilter] = useState<QuadrantFilter>("ALL");
  const [activeAct, setActiveAct] = useState<number>(0);

  const [metrics, setMetrics] = useState<MetricsSummary | null>(null);
  const [gap, setGap] = useState<GapSummary | null>(null);
  const [integrity, setIntegrity] = useState<IntegritySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const [gapError, setGapError] = useState<string | null>(null);
  const [integrityError, setIntegrityError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setMetricsError(null);
    setGapError(null);
    setIntegrityError(null);

    const [metricsResult, gapResult, integrityResult] = await Promise.allSettled([
      getJson("/api/v1/metrics", {
        validate: validateMetrics,
        timeoutMs: 9000,
      }),
      getJson("/api/v1/gap-analysis", {
        validate: validateGapSummary,
        timeoutMs: 9000,
      }),
      getJson("/data/api/integrity_summary.json", {
        validate: validateIntegritySummary,
        timeoutMs: 9000,
      }),
    ]);
    if (requestId !== requestIdRef.current) return;

    if (metricsResult.status === "fulfilled") {
      setMetrics(metricsResult.value);
    } else {
      setMetrics(null);
      setMetricsError(describeApiError(metricsResult.reason));
    }
    if (gapResult.status === "fulfilled") {
      setGap(gapResult.value);
    } else {
      setGap(null);
      setGapError(describeApiError(gapResult.reason));
    }
    if (integrityResult.status === "fulfilled") {
      setIntegrity(integrityResult.value);
    } else {
      setIntegrity(null);
      setIntegrityError(describeApiError(integrityResult.reason));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
    return () => {
      requestIdRef.current += 1;
    };
  }, [loadData]);

  useEffect(() => {
    let rafId = 0;
    let lastDiscreteAct = 0;
    const windows: Array<[number, number]> = [
      [0.0, 0.22],
      [0.26, 0.48],
      [0.52, 0.74],
      [0.78, 1.0],
    ];

    const syncVisibility = () => {
      const p = sceneStore.scrollProgress;
      const discreteAct = sceneStore.activeSection;
      if (discreteAct !== lastDiscreteAct) {
        lastDiscreteAct = discreteAct;
        setActiveAct(discreteAct);
      }

      for (let i = 0; i < windows.length; i++) {
        const el = actRefs.current[i];
        if (!el) continue;
        const [start, end] = windows[i];
        const alpha = windowOpacity(p, start, end);
        const yOffset = (1 - alpha) * 18;
        el.style.opacity = String(alpha);
        el.style.transform = `translate3d(0, ${yOffset.toFixed(1)}px, 0)`;
        el.style.visibility = alpha > 0.02 ? "visible" : "hidden";
      }
      rafId = requestAnimationFrame(syncVisibility);
    };

    const handleExternalFilter = (e: Event) => {
      const custom = e as CustomEvent<{ quadrant: QuadrantFilter }>;
      if (custom.detail?.quadrant) {
        setSelectedFilter(custom.detail.quadrant);
      }
    };

    window.addEventListener("quadrant-filter-changed", handleExternalFilter);
    rafId = requestAnimationFrame(syncVisibility);
    return () => {
      window.removeEventListener("quadrant-filter-changed", handleExternalFilter);
      cancelAnimationFrame(rafId);
    };
  }, []);

  const handleQuadrantSelect = (q: QuadrantFilter) => {
    soundEngine.playTick(q === "ALL" ? 1200 : 1480);
    sceneStore.activeQuadrantFilter = q;
    setSelectedFilter(q);
  };

  const openMetrics = (tab: "benchmark" | "taxonomy") => {
    soundEngine.playTick(1560);
    window.dispatchEvent(new CustomEvent("open-gap-modal", { detail: { tab } }));
  };

  const activeQuadrantDetail =
    selectedFilter === "ALL"
      ? null
      : RESEARCH_METRICS.gapTaxonomy.find((g) => g.id === selectedFilter) ?? null;

  const eceReduction =
    metrics && metrics.ece_before > 0
      ? Math.max(0, 1 - metrics.ece_after / metrics.ece_before) * 100
      : null;
  const anyLandingError = Boolean(metricsError || gapError || integrityError);

  return (
    <div
      id="scroll-container"
      className="relative z-10 h-[600vh] w-full pointer-events-none"
    >
      <div className="fixed inset-0 z-10 h-screen w-full overflow-hidden pointer-events-none">
        {/* ACT 01: ORBITAL SENTINEL-2 ACQUISITION */}
        <section
          ref={(el) => {
            actRefs.current[0] = el as HTMLDivElement | null;
          }}
          aria-label="Act 01 Orbital Sentinel-2 Acquisition"
          className="absolute inset-0 mx-auto flex max-w-[1480px] flex-col justify-end px-4 pb-24 sm:px-8 sm:pb-28"
        >
          <div className="pointer-events-auto max-h-[calc(100vh-140px)] max-w-4xl overflow-y-auto overflow-x-hidden pr-1">
            <p className="telemetry-kicker mb-3 text-[#2D5A43]">
              <TextScramble
                text="// 01 [CANOPY // GFW — SENTINEL-2 ORBITAL DESCENT]"
                trigger={activeAct === 0}
              />
            </p>
            <h1 className="display-heading text-3xl font-extrabold text-[#1A221E] sm:text-5xl lg:text-[54px]">
              MAPPING THE{" "}
              <span className="text-[#B03A2E]">DEFORESTATION</span> GAP
            </h1>
            <p className="mt-4 max-w-xl font-mono text-[13px] leading-[1.65] text-[#4A5751]/70">
              High-resolution 10m Copernicus Sentinel-2 MSI acquisition across
              active tropical fronts in Rondônia, Brazil (
              <code className="text-[#2D5A43]">EPSG:32720</code>), bridging
              macro-scale structural ResNet50 land-cover transitions with coarse
              30m Hansen / Global Forest Watch pixel thresholds.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <Link
                href="/login"
                onMouseEnter={() => soundEngine.playTick(1460)}
                className="relative inline-flex items-center gap-2 border border-[#2D5A43]/45 bg-[#2D5A43]/10 px-4 py-2.5 font-mono text-[10px] font-bold tracking-[0.14em] text-[#2D5A43] transition-colors hover:bg-[#2D5A43]/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5A43]"
              >
                <CornerBrackets />
                <span>OPEN PORTAL GATEWAY</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={() => openMetrics("benchmark")}
                onMouseEnter={() => soundEngine.playTick(1460)}
                className="relative inline-flex items-center gap-2 border border-[rgba(28,38,33,0.20)] bg-[#fbfaf7]/85 px-4 py-2.5 font-mono text-[10px] font-bold tracking-[0.14em] text-[#4A5751] transition-colors hover:border-[#2d5a43]/50 hover:text-[#1A221E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5A43]"
              >
                <Database className="h-3.5 w-3.5" aria-hidden="true" />
                <span>INSPECT BENCHMARK TELEMETRY</span>
              </button>
            </div>

            {/* 3 Telemetry Stat Badges with Corner L-Brackets */}
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                { label: "BENCHMARK CORPUS", value: "27,000 EUROSAT PATCHES" },
                { label: "ORBITAL RESOLUTION", value: "10m SENTINEL-2 GSD" },
                { label: "SPATIAL FOOTPRINT", value: "40.96 ha TILE GRID" },
              ].map((badge) => (
                <div
                  key={badge.label}
                  className="hud-glass relative px-3.5 py-2.5"
                >
                  <CornerBrackets />
                  <div className="font-mono text-[9px] tracking-[0.16em] text-[#6F7D76]">
                    {badge.label}
                  </div>
                  <div className="mt-1 font-mono text-xs font-bold tracking-wider text-[#1A221E]">
                    {badge.value}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ACT 02: EUROSAT & RESNET50 TRANSFER LEARNING (Right-Aligned) */}
        <section
          ref={(el) => {
            actRefs.current[1] = el as HTMLDivElement | null;
          }}
          aria-label="Act 02 ResNet50 Transfer Learning"
          className="absolute inset-0 mx-auto flex max-w-[1480px] items-center justify-end px-4 sm:px-8"
          style={{ opacity: 0, visibility: "hidden" }}
        >
          <div className="hud-glass pointer-events-auto relative max-h-[calc(100vh-142px)] w-full max-w-2xl overflow-y-auto p-5 sm:p-6">
            <CornerBrackets />
            <p className="telemetry-kicker mb-3 text-[#A87424]">
              <TextScramble
                text={
                  metrics
                    ? `// 02 [RESNET50 // MACRO-F1: ${metrics.macro_f1.toFixed(4)}]`
                    : "// 02 [RESNET50 // LIVE BENCHMARK]"
                }
                trigger={activeAct === 1}
              />
            </p>
            <h2 className="display-heading text-3xl font-extrabold text-[#1A221E] sm:text-4xl">
              <TextScramble
                text="RESNET50 SPECTRAL INTELLIGENCE."
                trigger={activeAct === 1}
              />
            </h2>
            <p className="mt-3 font-mono text-[12px] leading-[1.65] text-[#4A5751]/70">
              {metrics ? (
                <>
                  Two-phase differential transfer learning (
                  {formatNumber(metrics.total_parameters)} parameters) over{" "}
                  {formatNumber(metrics.dataset.total_patches)} EuroSAT patches
                  with D₄ dihedral symmetry and label-smoothed cross-entropy (ε
                  = 0.1). Post-hoc Temperature Scaling (
                  <span className="text-[#A87424]">
                    T = {metrics.temperature.toFixed(4)}
                  </span>
                  ) compresses Expected Calibration Error from{" "}
                  <span className="text-[#1A221E]">
                    {metrics.ece_before.toFixed(4)}
                  </span>{" "}
                  to{" "}
                  <span className="text-[#2D5A43]">
                    {metrics.ece_after.toFixed(4)}
                  </span>
                  .
                </>
              ) : loading ? (
                <>
                  Loading live EuroSAT benchmark metrics from{" "}
                  <code className="text-[#2D5A43]">/api/v1/metrics</code>...
                </>
              ) : (
                <>
                  Live benchmark metrics are unavailable. No fallback values are
                  shown. Use Retry in the class explorer below.
                </>
              )}
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2.5 border-y border-[rgba(28,38,33,0.14)] py-3">
              <div>
                <div className="font-mono text-[9px] tracking-[0.14em] text-[#6F7D76]">
                  TEST ACCURACY
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold text-[#2D5A43]">
                  {metrics ? formatPercent(metrics.accuracy) : "—"}
                </div>
              </div>
              <div>
                <div className="font-mono text-[9px] tracking-[0.14em] text-[#6F7D76]">
                  COHEN&apos;S κ
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold text-[#1A221E]">
                  {metrics ? metrics.cohen_kappa.toFixed(4) : "—"}
                </div>
              </div>
              <div>
                <div className="font-mono text-[9px] tracking-[0.14em] text-[#6F7D76]">
                  ECE REDUCTION
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold text-[#A87424]">
                  {eceReduction !== null ? `${eceReduction.toFixed(1)}%` : "—"}
                </div>
              </div>
            </div>

            <div className="mt-3">
              <LandCoverExplorer
                metrics={metrics}
                loading={loading}
                error={metricsError}
                onRetry={() => void loadData()}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openMetrics("benchmark")}
                onMouseEnter={() => soundEngine.playTick(1460)}
                className="relative inline-flex items-center gap-2 border border-[#2D5A43]/45 bg-[#2D5A43]/10 px-4 py-2 font-mono text-[10px] font-bold tracking-[0.14em] text-[#2D5A43] transition-colors hover:bg-[#2D5A43]/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5A43]"
              >
                <CornerBrackets />
                <span>INSPECT FULL CLASS TELEMETRY &gt;</span>
              </button>
              {metricsError && metrics && (
                <span className="font-mono text-[8px] text-[#8A5B14]">
                  Refresh failed: {metricsError}
                </span>
              )}
            </div>
          </div>
        </section>

        {/* ACT 03: BI-TEMPORAL CHANGE & GFW GAP TAXONOMY (Left-Aligned) */}
        <section
          ref={(el) => {
            actRefs.current[2] = el as HTMLDivElement | null;
          }}
          aria-label="Act 03 Spatial Gap Taxonomy"
          className="absolute inset-0 mx-auto flex max-w-[1480px] items-center justify-start px-4 sm:px-8"
          style={{ opacity: 0, visibility: "hidden" }}
        >
          <div className="hud-glass pointer-events-auto relative max-h-[calc(100vh-156px)] w-full max-w-xl overflow-y-auto overflow-x-hidden p-5 sm:p-6">
            <CornerBrackets />
            <p className="telemetry-kicker mb-3 text-[#B03A2E]">
              <TextScramble
                text="// 03 [SPATIAL GAP TAXONOMY // Q1–Q4]"
                trigger={activeAct === 2}
              />
            </p>
            <h2 className="display-heading text-3xl font-extrabold text-[#1A221E] sm:text-4xl">
              <TextScramble
                text="BEYOND PIXEL THRESHOLDS."
                trigger={activeAct === 2}
              />
            </h2>
            <p className="mt-4 font-mono text-[12px] leading-[1.65] text-[#4A5751]/70">
              {gap
                ? `Co-registered bi-temporal CNN transitions (T₁ ${gap.aoi.t1_year} → T₂ ${gap.aoi.t2_year}) cross-referenced against Hansen GFC lossyear isolate `
                : "Co-registered bi-temporal CNN transitions cross-referenced against Hansen GFC lossyear isolate "}
              <span className="text-[#B03A2E]">Q1 Confirmed Loss</span>,{" "}
              <span className="text-[#B03A2E]">
                Q2 Selective-Logging Omission
              </span>
              , and{" "}
              <span className="text-[#A87424]">
                Q3 Fishbone / Smallholder Commission
              </span>
              .{" "}
              {gap
                ? "Tile counts below are read live from /api/v1/gap-analysis."
                : loading
                  ? "Live gap counts are loading..."
                  : "Live gap counts are unavailable and are not estimated."}
            </p>

            {/* Interactive Q1-Q4 Filter Pills */}
            <div className="mt-5 flex flex-wrap gap-2">
              {QUADRANT_FILTERS.map((item) => {
                const active = selectedFilter === item.id;
                const count = gap
                  ? item.id === "ALL"
                    ? gap.n_tiles
                    : gap.quadrant_counts[item.id]
                  : null;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleQuadrantSelect(item.id)}
                    onMouseEnter={() => soundEngine.playTick(1340)}
                    style={{
                      borderColor: active
                        ? item.accent
                        : "rgba(28,38,33,0.18)",
                      color: active ? item.accent : "#6F7D76",
                    }}
                    className="border bg-[#fbfaf7]/90 px-2.5 py-1.5 font-mono text-[9px] font-bold tracking-[0.1em] transition-all hover:text-[#1A221E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5A43]"
                  >
                    {item.label}
                    {count !== null && (
                      <span className="ml-1.5 text-[8px] opacity-75">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {activeQuadrantDetail && (
              <div
                className="mt-4 border-l-2 bg-[#fbfaf7]/90 p-3 font-mono text-[11px] leading-relaxed text-[#1A221E]"
                style={{ borderLeftColor: activeQuadrantDetail.color }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                  <span style={{ color: activeQuadrantDetail.color }}>
                    {activeQuadrantDetail.id} — {activeQuadrantDetail.label}
                  </span>
                  {gap && (
                    <span className="text-[9px] font-medium text-[#2D5A43]">
                      {gap.quadrant_counts[activeQuadrantDetail.id]} tiles ·{" "}
                      {formatNumber(
                        gap.quadrant_area_ha[activeQuadrantDetail.id],
                        2
                      )}{" "}
                      ha
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[#4A5751]/70">
                  {activeQuadrantDetail.description}
                </p>
              </div>
            )}

            {gap && (
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[9px] text-[#6F7D76]">
                <span>
                  AGREEMENT{" "}
                  <span className="font-bold text-[#1A221E]">
                    {formatPercent(gap.metrics.agreement_rate)}
                  </span>
                </span>
                <span>
                  MCNEMAR p ={" "}
                  <span className="font-bold text-[#1A221E]">
                    {gap.mcnemar.p_value.toFixed(4)}
                  </span>
                </span>
                <span>
                  MORAN&apos;S I{" "}
                  <span className="font-bold text-[#1A221E]">
                    {gap.morans_i ? gap.morans_i.I.toFixed(4) : "not available"}
                  </span>
                </span>
                <span>
                  SAMPLE n ={" "}
                  <span className="font-bold text-[#1A221E]">{gap.n_tiles}</span>
                </span>
              </div>
            )}

            {gapError && !gap && (
              <div
                role="alert"
                className="mt-4 flex flex-wrap items-center justify-between gap-2 border border-[#A87424]/35 bg-[#A87424]/[0.05] px-3 py-2 font-mono text-[9px] text-[#8A5B14]"
              >
                <span>Gap analysis unavailable: {gapError}</span>
                <button
                  type="button"
                  onClick={() => void loadData()}
                  className="inline-flex items-center gap-1 border border-[#A87424]/40 px-2 py-1 text-[8px] font-bold uppercase tracking-[0.09em] text-[#1A221E] hover:bg-[#A87424]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5A43]"
                >
                  <RotateCw className="h-3 w-3" aria-hidden="true" />
                  Retry
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => openMetrics("taxonomy")}
              onMouseEnter={() => soundEngine.playTick(1460)}
              className="relative mt-5 inline-flex items-center gap-2 border border-[rgba(28,38,33,0.24)] bg-[#1a221e]/[0.05] px-4 py-2 font-mono text-[10px] font-bold tracking-[0.14em] text-[#1A221E] transition-all hover:border-[#B03A2E]/60 hover:text-[#B03A2E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5A43]"
            >
              <CornerBrackets />
              <span>MCNEMAR χ² &amp; MORAN&apos;S I DIAGNOSTICS &gt;</span>
            </button>
          </div>
        </section>

        {/* ACT 04: PORTAL WORKSPACES, PIPELINE & REPRODUCIBLE OPEN SCIENCE */}
        <section
          ref={(el) => {
            actRefs.current[3] = el as HTMLDivElement | null;
          }}
          aria-label="Act 04 Portal Workspaces and Reproducible Open Science"
          className="absolute inset-0 mx-auto flex max-w-[1480px] items-center justify-center px-4 pt-16 pb-24 sm:px-8"
          style={{ opacity: 0, visibility: "hidden" }}
        >
          <div className="pointer-events-auto max-h-[calc(100vh-176px)] w-full max-w-6xl overflow-y-auto overflow-x-hidden py-1">
            <div className="text-center">
              <p className="telemetry-kicker mb-1.5 text-[#2D5A43]">
                <TextScramble
                  text="// 04 [CANOPY // GFW — PORTAL WORKSPACES & OPEN SCIENCE]"
                  trigger={activeAct === 3}
                />
              </p>
              <h2 className="display-heading text-3xl font-extrabold text-[#1A221E] sm:text-4xl">
                ONE CANOPY.{" "}
                <span className="text-[#2D5A43]">FOUR WORKSPACES.</span>
              </h2>
              <p className="mx-auto mt-2 max-w-2xl font-mono text-[10.5px] leading-relaxed text-[#4A5751]/70">
                Move from orbital evidence to field verification. Each role
                enters a dedicated workspace with shared alert state and
                clearly labelled live, static and demo data.
              </p>
            </div>

            <div className="mt-3 text-left">
              <SixStagePipeline
                metrics={metrics}
                gap={gap}
                integrity={integrity}
                loading={loading}
              />
            </div>

            <div className="mt-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="telemetry-kicker text-[10px] text-[#2D5A43]">
                  ROLE GATEWAY
                </p>
                <span className="font-mono text-[8px] uppercase tracking-[0.1em] text-[#6F7D76]">
                  Frontend demo auth · browser-local session and alerts
                </span>
              </div>
              <PortalRoleGrid />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-[rgba(28,38,33,0.14)] pt-3 font-mono text-[9px] text-[#6F7D76]">
              {integrity ? (
                <span>
                  LOCAL SNAPSHOT: {integrity.workspace_audit.checks_passed}/
                  {integrity.workspace_audit.checks_total} AUDIT ·{" "}
                  {formatNumber(integrity.pytest.passed)} PYTEST · ONNX MAX |Δ|{" "}
                  {integrity.onnx_parity.max_abs_diff.toExponential(2)}
                </span>
              ) : loading ? (
                <span>Loading local integrity snapshot...</span>
              ) : (
                <span className="text-[#8A5B14]">
                  Integrity snapshot unavailable
                  {integrityError ? `: ${integrityError}` : "."}
                </span>
              )}

              <a
                href={REPOSITORY_URL}
                target="_blank"
                rel="noopener noreferrer"
                onMouseEnter={() => soundEngine.playTick(1520)}
                className="inline-flex items-center gap-1.5 text-[#4A5751] transition-colors hover:text-[#2D5A43] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5A43]"
              >
                <GitBranch className="h-3 w-3" aria-hidden="true" />
                GitHub source &amp; weights
                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
              </a>
              <a
                href={DOCUMENTATION_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[#4A5751] transition-colors hover:text-[#2D5A43] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5A43]"
              >
                Documentation
                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
              </a>

              <button
                type="button"
                onClick={() => openMetrics("benchmark")}
                onMouseEnter={() => soundEngine.playTick(1460)}
                className="inline-flex items-center gap-1.5 border border-[#2D5A43]/45 bg-[#2D5A43]/10 px-3 py-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-[#2D5A43] transition-colors hover:bg-[#2D5A43]/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5A43]"
              >
                <Database className="h-3 w-3" aria-hidden="true" />
                Benchmark telemetry
              </button>

              {anyLandingError && (
                <button
                  type="button"
                  onClick={() => void loadData()}
                  className="inline-flex items-center gap-1.5 border border-[rgba(28,38,33,0.16)] px-2.5 py-1.5 font-mono text-[8px] font-bold uppercase tracking-[0.1em] text-[#4A5751] transition-colors hover:border-[#2D5A43]/45 hover:text-[#2D5A43] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5A43]"
                >
                  <RotateCw className="h-3 w-3" aria-hidden="true" />
                  Retry data fetch
                </button>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
