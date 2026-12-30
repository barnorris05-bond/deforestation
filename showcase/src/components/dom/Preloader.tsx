"use client";

import { useEffect, useRef, useState } from "react";
import { sceneStore } from "@/state/sceneStore";

const SUBSYSTEM_CHECKS = [
  { threshold: 28, label: "[OK] SENTINEL2_CRS_EPSG32720" },
  { threshold: 62, label: "[OK] RESNET50_WEIGHTS_T0.5794" },
  { threshold: 92, label: "[OK] WEBGL_INSTANCED_BUFFERS" },
] as const;

export default function Preloader() {
  const [dismissed, setDismissed] = useState(false);
  const [fading, setFading] = useState(false);
  const pctRef = useRef<HTMLSpanElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const checkRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    const minDuration = 950;
    let doneTriggered = false;

    const tick = (now: number) => {
      const elapsed = now - start;
      const timeProgress = Math.min(100, (elapsed / minDuration) * 100);
      const targetProgress = sceneStore.isLoaded
        ? timeProgress
        : Math.min(88, timeProgress);

      sceneStore.loadProgress = Math.round(targetProgress);

      if (pctRef.current) {
        pctRef.current.textContent = `${String(sceneStore.loadProgress).padStart(
          2,
          "0"
        )}%`;
      }
      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${sceneStore.loadProgress / 100})`;
      }

      for (let i = 0; i < SUBSYSTEM_CHECKS.length; i++) {
        const el = checkRefs.current[i];
        if (el) {
          el.style.opacity =
            sceneStore.loadProgress >= SUBSYSTEM_CHECKS[i].threshold ? "1" : "0.22";
        }
      }

      if (sceneStore.isLoaded && elapsed >= minDuration && !doneTriggered) {
        doneTriggered = true;
        setFading(true);
        window.setTimeout(() => {
          setDismissed(true);
        }, 420);
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  if (dismissed) return null;

  return (
    <div
      aria-live="polite"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#f4f1ea] px-6 transition-opacity duration-400 ${
        fading ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <div className="w-full max-w-md border border-[rgba(28,38,33,0.16)] bg-[#fbfaf7] p-6 shadow-sm">
        <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.16em] text-[#6f7d76]">
          <span>CANOPY // GFW BOOT</span>
          <span ref={pctRef} className="font-bold text-[#2d5a43]">
            00%
          </span>
        </div>

        <div className="mt-3 h-[2px] w-full overflow-hidden bg-[rgba(28,38,33,0.1)]">
          <div
            ref={barRef}
            className="h-full w-full origin-left bg-gradient-to-r from-[#2d5a43] via-[#4a707a] to-[#a87424]"
            style={{ transform: "scaleX(0)" }}
          />
        </div>

        <div className="mt-4 space-y-1.5 font-mono text-[11px] tracking-wider text-[#1a221e]">
          {SUBSYSTEM_CHECKS.map((item, idx) => (
            <div
              key={item.label}
              ref={(el) => {
                checkRefs.current[idx] = el;
              }}
              style={{ opacity: 0.22 }}
              className="transition-opacity duration-200"
            >
              <span className="text-[#2d5a43]">{item.label.slice(0, 4)}</span>
              <span>{item.label.slice(4)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
