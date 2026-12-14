"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Cpu, Database, GitBranch, Layers } from "lucide-react";
import {
  RESEARCH_METRICS,
  type QuadrantFilter,
} from "@/data/researchMetrics";
import { sceneStore } from "@/state/sceneStore";
import { clamp } from "@/utils/math";
import { soundEngine } from "@/utils/soundEngine";
import TextScramble from "@/components/dom/TextScramble";

const QUADRANT_FILTERS: Array<{
  id: QuadrantFilter;
  label: string;
  accent: string;
}> = [
  { id: "ALL", label: "ALL QUADRANTS", accent: "#F5F5F7" },
  { id: "Q1", label: "Q1 CONFIRMED LOSS", accent: "#FF2A3C" },
  { id: "Q2", label: "Q2 OMISSION GAP", accent: "#FFB020" },
  { id: "Q3", label: "Q3 EARLY COMMISSION", accent: "#FF1E56" },
  { id: "Q4", label: "Q4 INTACT CANOPY", accent: "#00FF88" },
];

function CornerBrackets() {
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-2 w-2 border-l border-t border-white/30"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-0 h-2 w-2 border-r border-t border-white/30"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 h-2 w-2 border-b border-l border-white/30"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 h-2 w-2 border-b border-r border-white/30"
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
  const [selectedFilter, setSelectedFilter] = useState<QuadrantFilter>("ALL");
  const [activeAct, setActiveAct] = useState<number>(0);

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

  return (
    <div
      id="scroll-container"
      className="relative z-10 h-[600vh] w-full pointer-events-none"
    >
      <div className="sticky top-0 h-screen w-full overflow-hidden">
        {/* ACT 01: ORBITAL SENTINEL-2 ACQUISITION */}
        <section
          ref={(el) => {
            actRefs.current[0] = el as HTMLDivElement | null;
          }}
          aria-label="Act 01 Orbital Sentinel-2 Acquisition"
          className="absolute inset-0 mx-auto flex max-w-[1480px] flex-col justify-end px-4 pb-20 sm:px-8 sm:pb-24"
        >
          <div className="max-w-2xl">
            <p className="telemetry-kicker mb-3 text-[#00FF88]">
              <TextScramble
                text="// 01 [SENTINEL-2 MSI // MULTI-TEMPORAL REMOTE SENSING]"
                trigger={activeAct === 0}
              />
            </p>
            <h1 className="display-heading text-4xl font-extrabold text-[#F5F5F7] sm:text-6xl lg:text-7xl">
              MAPPING THE{" "}
              <span className="text-[#FF2A3C]">DEFORESTATION</span> GAP
            </h1>
            <p className="mt-4 max-w-xl font-mono text-[13px] leading-[1.65] text-[#8A938E]">
              High-resolution 10m Copernicus Sentinel-2 MSI acquisition across
              active tropical fronts in Rondônia, Brazil (
              <code className="text-[#F5F5F7]">EPSG:32720</code>), bridging
              macro-scale structural ResNet50 land-cover transitions with coarse
              30m Hansen / Global Forest Watch pixel thresholds.
            </p>

            {/* 3 Telemetry Stat Badges with Corner L-Brackets */}
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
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
                  <div className="font-mono text-[9px] tracking-[0.16em] text-[#8A938E]">
                    {badge.label}
                  </div>
                  <div className="mt-1 font-mono text-xs font-bold tracking-wider text-[#F5F5F7]">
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
          <div className="hud-glass relative max-w-xl p-6 sm:p-8 pointer-events-auto">
            <CornerBrackets />
            <p className="telemetry-kicker mb-3 text-[#FFB020]">
              <TextScramble
                text="// 02 [RESNET50 // MACRO-F1: 0.9743]"
                trigger={activeAct === 1}
              />
            </p>
            <h2 className="display-heading text-3xl font-extrabold text-[#F5F5F7] sm:text-5xl">
              <TextScramble
                text="RESNET50 SPECTRAL INTELLIGENCE."
                trigger={activeAct === 1}
              />
            </h2>
            <p className="mt-4 font-mono text-[13px] leading-[1.65] text-[#8A938E]">
              Two-phase differential transfer learning (24.56M parameters) over
              27,000 EuroSAT patches with D₄ dihedral symmetry and label-smoothed
              cross-entropy (ε = 0.1). Post-hoc Temperature Scaling (
              <span className="text-[#FFB020]">T = 0.5794</span>) compresses
              Expected Calibration Error from{" "}
              <span className="text-[#F5F5F7]">0.0961</span> to{" "}
              <span className="text-[#00FF88]">0.0055</span>.
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2.5 border-y border-white/10 py-3.5">
              <div>
                <div className="font-mono text-[9px] tracking-[0.14em] text-[#8A938E]">
                  TEST ACCURACY
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold text-[#00FF88]">
                  97.52%
                </div>
              </div>
              <div>
                <div className="font-mono text-[9px] tracking-[0.14em] text-[#8A938E]">
                  COHEN&apos;S κ
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold text-[#F5F5F7]">
                  0.9724
                </div>
              </div>
              <div>
                <div className="font-mono text-[9px] tracking-[0.14em] text-[#8A938E]">
                  ECE DROP
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold text-[#FFB020]">
                  94.3%
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openMetrics("benchmark")}
              onMouseEnter={() => soundEngine.playTick(1460)}
              className="relative mt-5 inline-flex items-center gap-2 border border-[#00FF88]/45 bg-[#00FF88]/10 px-4 py-2.5 font-mono text-[11px] font-bold tracking-[0.14em] text-[#00FF88] transition-all hover:bg-[#00FF88]/20"
            >
              <CornerBrackets />
              <span>INSPECT CLASS METRICS &gt;</span>
            </button>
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
          <div className="hud-glass relative max-w-xl p-6 sm:p-8 pointer-events-auto">
            <CornerBrackets />
            <p className="telemetry-kicker mb-3 text-[#FF2A3C]">
              <TextScramble
                text="// 03 [SPATIAL GAP TAXONOMY // Q1–Q4]"
                trigger={activeAct === 2}
              />
            </p>
            <h2 className="display-heading text-3xl font-extrabold text-[#F5F5F7] sm:text-5xl">
              <TextScramble
                text="BEYOND PIXEL THRESHOLDS."
                trigger={activeAct === 2}
              />
            </h2>
            <p className="mt-4 font-mono text-[13px] leading-[1.65] text-[#8A938E]">
              Co-registered bi-temporal CNN transitions (T₁ 2017 → T₂ 2024)
              cross-referenced against Hansen GFC{" "}
              <code className="text-[#F5F5F7]">lossyear</code> isolate{" "}
              <span className="text-[#FF2A3C]">Q1 Confirmed Loss</span>,{" "}
              <span className="text-[#FFB020]">
                Q2 Selective-Logging Omission
              </span>
              , and{" "}
              <span className="text-[#FF1E56]">
                Q3 Fishbone / Smallholder Commission
              </span>
              .
            </p>

            {/* Interactive Q1-Q4 Filter Pills */}
            <div className="mt-5 flex flex-wrap gap-2">
              {QUADRANT_FILTERS.map((item) => {
                const active = selectedFilter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleQuadrantSelect(item.id)}
                    onMouseEnter={() => soundEngine.playTick(1340)}
                    style={{
                      borderColor: active
                        ? item.accent
                        : "rgba(255,255,255,0.14)",
                      color: active ? item.accent : "#8A938E",
                    }}
                    className="border bg-black/40 px-2.5 py-1.5 font-mono text-[10px] font-bold tracking-[0.12em] transition-all hover:text-[#F5F5F7]"
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {activeQuadrantDetail && (
              <div className="mt-4 border-l-2 border-[#FF2A3C] bg-black/45 p-3 font-mono text-[11px] leading-relaxed text-[#F5F5F7]">
                <div className="font-bold text-[#00FF88]">
                  {activeQuadrantDetail.id} — {activeQuadrantDetail.label}
                </div>
                <p className="mt-1 text-[#8A938E]">
                  {activeQuadrantDetail.description}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => openMetrics("taxonomy")}
              onMouseEnter={() => soundEngine.playTick(1460)}
              className="relative mt-5 inline-flex items-center gap-2 border border-white/25 bg-white/5 px-4 py-2 font-mono text-[10px] font-bold tracking-[0.14em] text-[#F5F5F7] transition-all hover:border-[#FF2A3C]/60 hover:text-[#FF2A3C]"
            >
              <CornerBrackets />
              <span>MCNEMAR χ² &amp; MORAN&apos;S I DIAGNOSTICS &gt;</span>
            </button>
          </div>
        </section>

        {/* ACT 04: REPRODUCIBLE OPEN-SCIENCE & LIVE REPO (Center CTA) */}
        <section
          ref={(el) => {
            actRefs.current[3] = el as HTMLDivElement | null;
          }}
          aria-label="Act 04 Reproducible Open Science"
          className="absolute inset-0 mx-auto flex max-w-[1480px] flex-col items-center justify-center px-4 text-center sm:px-8"
          style={{ opacity: 0, visibility: "hidden" }}
        >
          <div className="max-w-3xl pointer-events-auto">
            <p className="telemetry-kicker mb-3 text-[#00FF88]">
              <TextScramble
                text="// 04 [VERIFIED OPEN SCIENCE // 43/43 AUDIT PASS]"
                trigger={activeAct === 3}
              />
            </p>
            <h2 className="display-heading text-4xl font-extrabold text-[#F5F5F7] sm:text-6xl">
              <TextScramble
                text="REPRODUCIBLE GEOSPATIAL AI."
                trigger={activeAct === 3}
              />
            </h2>
            <p className="mx-auto mt-4 max-w-xl font-mono text-[13px] leading-[1.65] text-[#8A938E]">
              Deterministic seed locking, strict CRS tiling contracts, and
              calibrated multi-temporal inference verified end-to-end.
            </p>

            <div className="mt-8 grid grid-cols-1 gap-4 text-left sm:grid-cols-3">
              <div className="hud-glass relative p-4">
                <CornerBrackets />
                <Cpu className="h-4 w-4 text-[#00FF88]" />
                <div className="mt-2.5 font-mono text-[11px] font-bold tracking-[0.12em] text-[#F5F5F7]">
                  174/174 PYTEST &amp; MYPY GATES
                </div>
                <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-[#8A938E]">
                  171 fast math/contract tests + 3 full smoke suites verified
                  with 43/43 automated audit checks.
                </p>
              </div>

              <div className="hud-glass relative p-4">
                <CornerBrackets />
                <Layers className="h-4 w-4 text-[#FFB020]" />
                <div className="mt-2.5 font-mono text-[11px] font-bold tracking-[0.12em] text-[#F5F5F7]">
                  WINDOWED RASTERIO (&lt;1.5GB RAM)
                </div>
                <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-[#8A938E]">
                  64×64px streaming GeoTIFF windows in EPSG:32720 keep inference
                  memory bounded on consumer hardware.
                </p>
              </div>

              <a
                href={RESEARCH_METRICS.repositoryUrl}
                target="_blank"
                rel="noopener noreferrer"
                onMouseEnter={() => soundEngine.playTick(1520)}
                className="hud-glass group relative block p-4 transition-colors hover:border-[#00FF88]/55"
              >
                <CornerBrackets />
                <div className="flex items-center justify-between">
                  <GitBranch className="h-4 w-4 text-[#FF2A3C]" />
                  <ArrowUpRight className="h-4 w-4 text-[#8A938E] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#00FF88]" />
                </div>
                <div className="mt-2.5 font-mono text-[11px] font-bold tracking-[0.12em] text-[#F5F5F7] group-hover:text-[#00FF88]">
                  SOURCE &amp; WEIGHTS ON GITHUB
                </div>
                <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-[#8A938E]">
                  barnorris05-bond/deforestation — full methodology, GEE scripts
                  &amp; gap tables.
                </p>
              </a>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => openMetrics("benchmark")}
                className="relative inline-flex items-center gap-2 border border-[#00FF88]/45 bg-[#00FF88]/10 px-5 py-2.5 font-mono text-[11px] font-bold tracking-[0.14em] text-[#00FF88] transition-colors hover:bg-[#00FF88]/20"
              >
                <CornerBrackets />
                <Database className="h-3.5 w-3.5" />
                <span>EXPLORE FULL BENCHMARK TELEMETRY</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
