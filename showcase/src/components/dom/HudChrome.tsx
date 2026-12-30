"use client";

import { useEffect, useRef } from "react";
import { sceneStore } from "@/state/sceneStore";
import {
  getActTargetProgress,
  scrollToProgress,
} from "@/components/dom/SmoothScroll";
import { soundEngine } from "@/utils/soundEngine";

const ROUTE_STOPS = [
  { id: "01", label: "ORBIT" },
  { id: "02", label: "BASIN" },
  { id: "03", label: "MORPH" },
  { id: "04", label: "PORTAL" },
] as const;

export default function HudChrome() {
  const actCounterRef = useRef<HTMLSpanElement | null>(null);
  const dotRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const descendHintRef = useRef<HTMLDivElement | null>(null);
  const morphPctRef = useRef<HTMLSpanElement | null>(null);
  const morphBarRef = useRef<HTMLDivElement | null>(null);
  const morphStatusRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    let lastSection = -1;
    let lastMorphPct = -1;

    const updateChrome = () => {
      const section = sceneStore.activeSection;
      if (section !== lastSection) {
        lastSection = section;
        if (actCounterRef.current) {
          actCounterRef.current.textContent = ROUTE_STOPS[section]?.id ?? "01";
        }
        for (let i = 0; i < dotRefs.current.length; i++) {
          const dot = dotRefs.current[i];
          if (dot) {
            dot.dataset.active = i === section ? "true" : "false";
          }
        }
      }

      const morphPct = Math.round(sceneStore.morphProgress * 100);
      if (morphPct !== lastMorphPct) {
        lastMorphPct = morphPct;
        if (morphPctRef.current) {
          morphPctRef.current.textContent = `${String(morphPct).padStart(2, "0")}%`;
        }
        if (morphBarRef.current) {
          morphBarRef.current.style.transform = `scaleX(${sceneStore.morphProgress})`;
        }
        if (morphStatusRef.current) {
          morphStatusRef.current.textContent =
            morphPct < 5
              ? "T1 BASELINE CANOPY"
              : morphPct < 90
                ? "T1 → T2 CLEARING MORPH"
                : "T2 LOSS + Q1/Q2 FRAMES";
        }
      }

      if (descendHintRef.current) {
        const fade = Math.max(0, 1 - sceneStore.scrollProgress * 6.5);
        descendHintRef.current.style.opacity = String(fade);
      }

      rafId = requestAnimationFrame(updateChrome);
    };

    rafId = requestAnimationFrame(updateChrome);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <>
      {/* Subtle scanline overlay preventing dark gradient banding */}
      <div
        aria-hidden="true"
        className="scanlines-overlay pointer-events-none fixed inset-0 z-20"
      />

      {/* Right-Edge 4-Stop Route Rail */}
      <aside
        aria-label="Scroll act route rail"
        className="pointer-events-auto fixed right-4 top-1/2 z-30 hidden -translate-y-1/2 flex-col items-end gap-3 sm:right-7 md:flex"
      >
        {ROUTE_STOPS.map((stop, idx) => (
          <button
            key={stop.id}
            ref={(el) => {
              dotRefs.current[idx] = el;
            }}
            data-active={idx === 0 ? "true" : "false"}
            type="button"
            onClick={() => {
              soundEngine.playTick(1400);
              scrollToProgress(getActTargetProgress(idx));
            }}
            aria-label={`Jump to Act ${stop.id} ${stop.label}`}
            className="group relative flex items-center gap-2 py-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5A43]"
          >
            <span className="font-mono text-[8.5px] font-bold tracking-[0.14em] text-[#6F7D76] opacity-0 transition-all duration-200 group-hover:opacity-100 group-data-[active=true]:text-[#2D5A43] group-data-[active=true]:opacity-100">
              {stop.id} {stop.label}
            </span>
            <span className="flex h-4 w-4 items-center justify-center">
              <span className="h-1.5 w-1.5 rounded-full bg-[#4A5751]/30 transition-all duration-300 group-hover:bg-[#2D5A43] group-data-[active=true]:h-2.5 group-data-[active=true]:w-2.5 group-data-[active=true]:bg-[#2D5A43] group-data-[active=true]:shadow-[0_0_10px_#2D5A43]" />
            </span>
          </button>
        ))}
      </aside>

      {/* Fixed Bottom Telemetry Bar */}
      <footer className="pointer-events-none fixed bottom-0 left-0 right-0 z-30">
        <div className="mx-auto flex max-w-[1480px] items-end justify-between gap-4 px-4 py-4 sm:px-8 sm:py-5">
          {/* Left Satellite Telemetry */}
          <div className="flex flex-col gap-1 font-mono text-[10px] tracking-[0.14em] text-[#6F7D76]">
            <div className="flex items-center gap-2">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#2D5A43] shadow-[0_0_8px_#2D5A43]" />
              <span className="text-[#1A221E]">AOI: RONDÔNIA // EPSG:32720</span>
            </div>
            <div className="text-[#4A5751]/75">
              RES: 10.0m GSD (640m TILE • 40.96 ha)
            </div>
          </div>

          {/* Center Bi-Temporal Timeline Readout + Initial Scroll Prompt */}
          <div className="hidden flex-col items-center gap-2 md:flex">
            <div
              ref={descendHintRef}
              className="flex flex-col items-center gap-1.5"
            >
              <span className="telemetry-kicker text-[9.5px] text-[#2D5A43]">
                SCROLL TO DESCEND
              </span>
              <div className="relative h-6 w-[1px] overflow-hidden bg-[#1a221e]/[0.12]">
                <div className="animate-scroll-line absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-transparent via-[#2D5A43] to-[#2D5A43]" />
              </div>
            </div>

            <div className="hud-glass flex items-center gap-3 rounded-full px-3.5 py-1.5 font-mono text-[9px] tracking-[0.12em]">
              <span className="text-[#2D5A43]">EPOCH: T1 (2017) → T2 (2024)</span>
              <span className="h-2.5 w-px bg-[#1a221e]/[0.12]" aria-hidden="true" />
              <span ref={morphStatusRef} className="text-[#4A5751]/75">
                T1 BASELINE CANOPY
              </span>
              <div className="h-1 w-16 overflow-hidden rounded-full bg-[#1a221e]/[0.08]">
                <div
                  ref={morphBarRef}
                  className="h-full w-full origin-left bg-gradient-to-r from-[#2D5A43] via-[#A87424] to-[#B03A2E]"
                  style={{ transform: "scaleX(0)" }}
                />
              </div>
              <span ref={morphPctRef} className="font-bold text-[#2D5A43]">
                00%
              </span>
            </div>
          </div>

          {/* Right Pagination Counter 01 / 04 */}
          <div className="flex items-baseline gap-1.5 font-mono">
            <span
              ref={actCounterRef}
              className="text-[28px] font-bold leading-none tracking-tight text-[#1A221E]"
            >
              01
            </span>
            <span className="text-[14px] font-medium text-[#6F7D76]">/ 04</span>
          </div>
        </div>
      </footer>
    </>
  );
}
