"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  LogIn,
  LogOut,
  Menu,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import CanopyEmblem from "@/components/portal/CanopyEmblem";
import WorkspaceSwitcher from "@/components/portal/WorkspaceSwitcher";
import { RESEARCH_METRICS } from "@/data/researchMetrics";
import { ROLES } from "@/lib/portalData";
import { sceneStore } from "@/state/sceneStore";
import { usePortalAuth } from "@/state/portalAuth";
import {
  getActTargetProgress,
  scrollToProgress,
} from "@/components/dom/SmoothScroll";
import { soundEngine } from "@/utils/soundEngine";

const NAV_ITEMS = [
  { id: 0, label: "01 ORBITAL" },
  { id: 1, label: "02 RESNET50" },
  { id: 2, label: "03 GAP TAXONOMY" },
  { id: 3, label: "04 PORTAL" },
] as const;

export default function HudNavbar() {
  const pillRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const [audioOn, setAudioOn] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { session, logout } = usePortalAuth();
  const activeRole = session ? ROLES[session.roleId] : null;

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

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen]);

  const handleJump = (actIndex: number) => {
    soundEngine.playTick(1420);
    scrollToProgress(getActTargetProgress(actIndex));
    setMobileOpen(false);
  };

  const handleToggleAudio = () => {
    const next = soundEngine.toggle();
    setAudioOn(next);
  };

  const handleOpenMetrics = () => {
    soundEngine.playTick(1560);
    setMobileOpen(false);
    window.dispatchEvent(
      new CustomEvent("open-gap-modal", { detail: { tab: "benchmark" } })
    );
  };

  const handleLogout = () => {
    soundEngine.playTick(1100);
    logout();
    setMobileOpen(false);
  };

  return (
    <header className="pointer-events-none fixed left-0 right-0 top-0 z-30">
      {/* Top 2px spectral scroll progress bar */}
      <div className="h-[2px] w-full overflow-hidden bg-white/5">
        <div
          ref={progressBarRef}
          className="h-full w-full origin-left bg-gradient-to-r from-[#00FF88] via-[#FFB020] to-[#FF2A3C]"
          style={{ transform: "scaleX(0)" }}
        />
      </div>

      <div className="mx-auto flex max-w-[1480px] items-center justify-between gap-2 px-3 py-3 sm:gap-3 sm:px-8 sm:py-4">
        {/* Left brand + emblem */}
        <button
          type="button"
          onClick={() => handleJump(0)}
          onMouseEnter={() => soundEngine.playTick(1100)}
          className="hud-glass pointer-events-auto group flex shrink-0 items-center gap-2.5 rounded-full px-3 py-2 transition-colors hover:border-[#00FF88]/45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00FF88]"
          aria-label="CANOPY GFW. Return to Act 01 Orbital Overview"
        >
          <CanopyEmblem
            size={24}
            className="text-[#00FF88] transition-transform duration-500 group-hover:rotate-45"
          />
          <span className="leading-none">
            <span className="block font-mono text-[10px] font-bold tracking-[0.14em] text-[#F5F5F7] sm:text-[11px] sm:tracking-[0.16em]">
              CANOPY <span className="text-[#00FF88]">//</span> GFW
            </span>
            <span className="mt-1 hidden font-mono text-[7.5px] font-medium tracking-[0.13em] text-[#8A938E] lg:block">
              OPERATIONAL INTELLIGENCE CLOUD
            </span>
          </span>
        </button>

        {/* Center glassmorphic section pills */}
        <nav
          aria-label="Landing narrative sections"
          className="hud-glass pointer-events-auto hidden items-center gap-0.5 rounded-full p-1.5 xl:flex"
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
              className="whitespace-nowrap rounded-full px-3 py-1.5 font-mono text-[9.5px] font-medium tracking-[0.12em] text-[#8A938E] transition-all duration-300 hover:text-[#F5F5F7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00FF88] data-[active=true]:bg-white/10 data-[active=true]:text-[#00FF88] data-[active=true]:shadow-[0_0_16px_rgba(0,255,136,0.18)]"
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Right utility and portal controls */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={handleToggleAudio}
            aria-label={audioOn ? "Mute orbital audio" : "Enable orbital audio"}
            className={`hud-glass flex h-9 w-9 items-center justify-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00FF88] ${
              audioOn
                ? "border-[#00FF88]/55 text-[#00FF88]"
                : "text-[#8A938E] hover:text-[#F5F5F7]"
            }`}
            title={
              audioOn
                ? "Mute sub-bass telemetry drone"
                : "Enable 52Hz telemetry drone"
            }
          >
            {audioOn ? (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={handleOpenMetrics}
            onMouseEnter={() => soundEngine.playTick(1350)}
            className="hud-glass hidden h-9 items-center gap-1.5 rounded-full px-3 font-mono text-[9.5px] font-bold tracking-[0.12em] text-[#F5F5F7] transition-all hover:border-[#FF2A3C]/60 hover:text-[#00FF88] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00FF88] sm:flex"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[#00FF88]" aria-hidden="true" />
            <span>METRICS</span>
          </button>

          {activeRole ? (
            <>
              <Link
                href={activeRole.workspaceHref}
                title={`${activeRole.user} · ${activeRole.displayName}`}
                aria-label={`Open ${activeRole.displayName} workspace`}
                className="hud-glass inline-flex h-9 items-center gap-1.5 rounded-full px-3 font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-[#F5F5F7] transition-all hover:border-[#00FF88]/50 hover:text-[#00FF88] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00FF88]"
              >
                <span className="hidden sm:inline">{activeRole.shortName}</span>
                <span className="sm:hidden">PORTAL</span>
                <ArrowUpRight
                  className="h-3 w-3 text-[#00FF88]"
                  aria-hidden="true"
                />
              </Link>
              <div className="hidden lg:block">
                <WorkspaceSwitcher compact />
              </div>
              <button
                type="button"
                onClick={handleLogout}
                aria-label={`Sign out ${activeRole.user}`}
                title="Sign out demo session"
                className="hud-glass flex h-9 w-9 items-center justify-center rounded-full text-[#8A938E] transition-colors hover:border-[#FF2A3C]/50 hover:text-[#FF8A95] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00FF88]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          ) : (
            <Link
              href="/login"
              onMouseEnter={() => soundEngine.playTick(1350)}
              aria-label="Open the CANOPY GFW role gateway"
              className="hud-glass inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 font-mono text-[9.5px] font-bold tracking-[0.12em] text-[#F5F5F7] transition-all hover:border-[#00FF88]/50 hover:text-[#00FF88] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00FF88]"
            >
              <LogIn className="h-3.5 w-3.5 text-[#00FF88]" aria-hidden="true" />
              <span>PORTAL</span>
            </Link>
          )}

          <a
            href={RESEARCH_METRICS.repositoryUrl}
            target="_blank"
            rel="noopener noreferrer"
            onMouseEnter={() => soundEngine.playTick(1350)}
            className="hud-glass hidden h-9 items-center gap-1 rounded-full px-3 font-mono text-[9.5px] font-bold tracking-[0.12em] text-[#F5F5F7] transition-all hover:border-[#00FF88]/50 hover:text-[#00FF88] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00FF88] 2xl:flex"
          >
            <span>GITHUB</span>
            <ArrowUpRight
              className="h-3.5 w-3.5 text-[#FF2A3C]"
              aria-hidden="true"
            />
          </a>

          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            aria-controls="landing-mobile-menu"
            className="hud-glass flex h-9 w-9 items-center justify-center rounded-full text-[#DCE3DF] transition-colors hover:border-[#00FF88]/45 hover:text-[#00FF88] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00FF88] xl:hidden"
          >
            {mobileOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div
          id="landing-mobile-menu"
          className="pointer-events-auto border-t border-white/10 bg-[#030605]/95 px-4 py-4 backdrop-blur-xl xl:hidden"
        >
          <nav
            aria-label="Landing narrative sections mobile"
            className="grid grid-cols-2 gap-1.5"
          >
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleJump(item.id)}
                className="border border-white/10 bg-white/[0.02] px-3 py-2 text-left font-mono text-[9.5px] font-bold tracking-[0.1em] text-[#DCE3DF] transition-colors hover:border-[#00FF88]/45 hover:text-[#00FF88] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00FF88]"
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
            {activeRole ? (
              <>
                <Link
                  href={activeRole.workspaceHref}
                  onClick={() => setMobileOpen(false)}
                  className="portal-btn-primary text-[9px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00FF88]"
                >
                  Open {activeRole.shortName} workspace
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </Link>
                <WorkspaceSwitcher compact />
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex h-8 items-center gap-1.5 border border-white/12 px-2.5 font-mono text-[9px] font-bold uppercase tracking-[0.09em] text-[#B7C1BC] transition-colors hover:border-[#FF2A3C]/50 hover:text-[#FF8A95] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00FF88]"
                >
                  <LogOut className="h-3 w-3" aria-hidden="true" />
                  Sign out
                </button>
              </>
            ) : (
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="portal-btn-primary text-[9px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00FF88]"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                Open portal gateway
              </Link>
            )}
            <button
              type="button"
              onClick={handleOpenMetrics}
              className="inline-flex h-8 items-center gap-1.5 border border-white/12 px-2.5 font-mono text-[9px] font-bold uppercase tracking-[0.09em] text-[#DCE3DF] transition-colors hover:border-[#00FF88]/45 hover:text-[#00FF88] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00FF88]"
            >
              <BarChart3 className="h-3 w-3 text-[#00FF88]" aria-hidden="true" />
              Benchmark telemetry
            </button>
            <a
              href={RESEARCH_METRICS.repositoryUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileOpen(false)}
              className="inline-flex h-8 items-center gap-1.5 border border-white/12 px-2.5 font-mono text-[9px] font-bold uppercase tracking-[0.09em] text-[#DCE3DF] transition-colors hover:border-[#00FF88]/45 hover:text-[#00FF88] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00FF88]"
            >
              GitHub
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
