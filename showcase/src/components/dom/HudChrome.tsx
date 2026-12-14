"use client";

import { useEffect, useRef } from "react";
import { sceneStore } from "@/state/sceneStore";
import { getActTargetProgress, scrollToProgress } from "@/components/dom/SmoothScroll";
import { soundEngine } from "@/utils/soundEngine";

const ACT_LABELS = ["01", "02", "03", "04"] as const;

export default function HudChrome() {
  const actCounterRef = useRef<HTMLSpanElement | null>(null);
  const dotRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const descendHintRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    let lastSection = -1;

    const updateChrome = () => {
      const section = sceneStore.activeSection;
      if (section !== lastSection) {
        lastSection = section;
        if (actCounterRef.current) {
          actCounterRef.current.textContent = ACT_LABELS[section] ?? "01";
        }
        for (let i = 0; i < dotRefs.current.length; i++) {
          const dot = dotRefs.current[i];
          if (dot) {
            dot.dataset.active = i === section ? "true" : "false";
          }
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
      {/* Subtle 0.025 scanline overlay preventing dark gradient banding */}
      <div
        aria-hidden="true"
        className="scanlines-overlay pointer-events-none fixed inset-0 z-20"
      />

      {/* Right-Edge Vertical 4-Dot Progress Indicator */}
      <aside
        aria-label="Scroll act progress"
        className="pointer-events-auto fixed right-4 top-1/2 z-30 hidden -translate-y-1/2 flex-col items-center gap-3 sm:right-7 md:flex"
      >
        {ACT_LABELS.map((label, idx) => (
          <button
            key={label}
            ref={(el) => {
              dotRefs.current[idx] = el;
            }}
            data-active={idx === 0 ? "true" : "false"}
            type="button"
            onClick={() => {
              soundEngine.playTick(1400);
              scrollToProgress(getActTargetProgress(idx));
            }}
            aria-label={`Jump to Act ${label}`}
            className="group relative flex h-5 w-5 items-center justify-center"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-white/30 transition-all duration-300 group-hover:bg-[#00FF88] group-data-[active=true]:h-2.5 group-data-[active=true]:w-2.5 group-data-[active=true]:bg-[#00FF88] group-data-[active=true]:shadow-[0_0_10px_#00FF88]" />
          </button>
        ))}
      </aside>

      {/* Fixed Bottom Telemetry Bar */}
      <footer className="pointer-events-none fixed bottom-0 left-0 right-0 z-30">
        <div className="mx-auto flex max-w-[1480px] items-end justify-between px-4 py-4 sm:px-8 sm:py-5">
          {/* Left Satellite Telemetry */}
          <div className="flex flex-col gap-1 font-mono text-[10px] tracking-[0.14em] text-[#8A938E]">
            <div className="flex items-center gap-2">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#00FF88] shadow-[0_0_8px_#00FF88]" />
              <span className="text-[#F5F5F7]">AOI: RONDÔNIA // EPSG:32720</span>
            </div>
            <div>RES: 10.0m GSD (640m TILE • 40.96 ha)</div>
          </div>

          {/* Center Scroll-to-Descend Indicator */}
          <div
            ref={descendHintRef}
            className="hidden flex-col items-center gap-2 md:flex"
          >
            <span className="telemetry-kicker text-[10px] text-[#8A938E]">
              SCROLL TO DESCEND
            </span>
            <div className="relative h-8 w-[1px] overflow-hidden bg-white/15">
              <div className="animate-scroll-line absolute inset-x-0 top-0 h-4 bg-gradient-to-b from-transparent via-[#00FF88] to-[#FF2A3C]" />
            </div>
          </div>

          {/* Right Pagination Counter 01 / 04 */}
          <div className="flex items-baseline gap-1.5 font-mono">
            <span
              ref={actCounterRef}
              className="text-[28px] font-bold leading-none tracking-tight text-[#F5F5F7]"
            >
              01
            </span>
            <span className="text-[14px] font-medium text-[#8A938E]">/ 04</span>
          </div>
        </div>
      </footer>
    </>
  );
}
