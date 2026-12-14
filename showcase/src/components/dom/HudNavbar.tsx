"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, BarChart3, Volume2, VolumeX } from "lucide-react";
import { RESEARCH_METRICS } from "@/data/researchMetrics";
import { sceneStore } from "@/state/sceneStore";
import { getActTargetProgress, scrollToProgress } from "@/components/dom/SmoothScroll";
import { soundEngine } from "@/utils/soundEngine";

const NAV_ITEMS = [
  { id: 0, label: "01 ORBITAL" },
  { id: 1, label: "02 RESNET50" },
  { id: 2, label: "03 GAP TAXONOMY" },
  { id: 3, label: "04 REPOSITORY" },
] as const;

export default function HudNavbar() {
  const pillRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const [audioOn, setAudioOn] = useState(false);

  useEffect(() => {
    let rafId = 0;
    const syncNav = () => {
      const active = sceneStore.activeSection;
      for (let i = 0; i < pillRefs.current.length; i++) {
        const el = pillRefs.current[i];
        if (!el) continue;
        const isActive = i === active;
        el.dataset.active = isActive ? "true" : "false";
      }
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${sceneStore.scrollProgress})`;
      }
      rafId = requestAnimationFrame(syncNav);
    };
    rafId = requestAnimationFrame(syncNav);
    return () => {
      cancelAnimationFrame(rafId);
      soundEngine.dispose();
    };
  }, []);

  const handleJump = (actIndex: number) => {
    soundEngine.playTick(1420);
    scrollToProgress(getActTargetProgress(actIndex));
  };

  const handleToggleAudio = () => {
    const next = soundEngine.toggle();
    setAudioOn(next);
  };

  const handleOpenMetrics = () => {
    soundEngine.playTick(1560);
    window.dispatchEvent(
      new CustomEvent("open-gap-modal", { detail: { tab: "benchmark" } })
    );
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-30 pointer-events-none">
      {/* Top 2px spectral scroll progress bar */}
      <div className="h-[2px] w-full bg-white/5 overflow-hidden">
        <div
          ref={progressBarRef}
          className="h-full w-full origin-left bg-gradient-to-r from-[#00FF88] via-[#FFB020] to-[#FF2A3C]"
          style={{ transform: "scaleX(0)" }}
        />
      </div>

      <div className="mx-auto flex max-w-[1480px] items-center justify-between gap-3 px-4 py-4 sm:px-8">
        {/* Left Orbital Radar SVG Emblem + Identity */}
        <button
          type="button"
          onClick={() => handleJump(0)}
          onMouseEnter={() => soundEngine.playTick(1100)}
          className="pointer-events-auto group flex items-center gap-3 rounded-full hud-glass px-3.5 py-2 transition-colors hover:border-[#00FF88]/45"
          aria-label="Return to Act 01 Orbital Overview"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            className="text-[#00FF88] transition-transform duration-500 group-hover:rotate-45"
            aria-hidden="true"
          >
            <circle
              cx="12"
              cy="12"
              r="9.5"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeDasharray="3 2"
            />
            <circle cx="12" cy="12" r="4.5" stroke="#FF2A3C" strokeWidth="1.3" />
            <line x1="12" y1="1" x2="12" y2="5" stroke="currentColor" strokeWidth="1.2" />
            <line x1="12" y1="19" x2="12" y2="23" stroke="currentColor" strokeWidth="1.2" />
            <line x1="1" y1="12" x2="5" y2="12" stroke="currentColor" strokeWidth="1.2" />
            <line x1="19" y1="12" x2="23" y2="12" stroke="currentColor" strokeWidth="1.2" />
          </svg>
          <span className="telemetry-kicker text-[11px] font-bold tracking-[0.16em] text-[#F5F5F7]">
            TERRA <span className="text-[#00FF88]">//</span> GAP-NET
          </span>
        </button>

        {/* Center Glassmorphic Section Pills */}
        <nav
          aria-label="Research narrative sections"
          className="pointer-events-auto hidden lg:flex items-center gap-1 rounded-full hud-glass p-1.5"
        >
          {NAV_ITEMS.map((item, idx) => (
            <button
              key={item.id}
              ref={(el) => {
                pillRefs.current[idx] = el;
              }}
              data-active={idx === 0 ? "true" : "false"}
              type="button"
              onClick={() => handleJump(item.id)}
              onMouseEnter={() => soundEngine.playTick(1280)}
              className="rounded-full px-3.5 py-1.5 font-mono text-[10px] font-medium tracking-[0.14em] text-[#8A938E] transition-all duration-300 hover:text-[#F5F5F7] data-[active=true]:bg-white/10 data-[active=true]:text-[#00FF88] data-[active=true]:shadow-[0_0_16px_rgba(0,255,136,0.18)]"
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Right Utility Controls */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleAudio}
            aria-label={audioOn ? "Mute orbital audio" : "Enable orbital audio"}
            className={`hud-glass flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
              audioOn
                ? "border-[#00FF88]/55 text-[#00FF88]"
                : "text-[#8A938E] hover:text-[#F5F5F7]"
            }`}
            title={audioOn ? "Mute sub-bass telemetry drone" : "Enable 52Hz telemetry drone"}
          >
            {audioOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={handleOpenMetrics}
            onMouseEnter={() => soundEngine.playTick(1350)}
            className="hud-glass relative flex items-center gap-1.5 rounded-full px-3.5 py-2 font-mono text-[10px] font-bold tracking-[0.14em] text-[#F5F5F7] transition-all hover:border-[#FF2A3C]/60 hover:text-[#00FF88]"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[#00FF88]" />
            <span>METRICS</span>
          </button>

          <a
            href={RESEARCH_METRICS.repositoryUrl}
            target="_blank"
            rel="noopener noreferrer"
            onMouseEnter={() => soundEngine.playTick(1350)}
            className="hud-glass hidden sm:flex items-center gap-1 rounded-full px-3.5 py-2 font-mono text-[10px] font-bold tracking-[0.14em] text-[#F5F5F7] transition-all hover:border-[#00FF88]/50 hover:text-[#00FF88]"
          >
            <span>GITHUB</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-[#FF2A3C]" />
          </a>
        </div>
      </div>
    </header>
  );
}
