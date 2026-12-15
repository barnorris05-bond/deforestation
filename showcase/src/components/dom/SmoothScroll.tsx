"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { sceneStore } from "@/state/sceneStore";
import { clamp } from "@/utils/math";

gsap.registerPlugin(ScrollTrigger);

let lenisSingleton: Lenis | null = null;

export function scrollToProgress(progress: number): void {
  const clamped = clamp(progress, 0, 1);
  if (lenisSingleton) {
    const maxScroll = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight
    );
    lenisSingleton.scrollTo(clamped * maxScroll, {
      duration: 1.35,
      easing: (t) => 1 - Math.pow(1 - t, 3),
    });
    return;
  }
  const maxScroll = Math.max(
    1,
    document.documentElement.scrollHeight - window.innerHeight
  );
  window.scrollTo({ top: clamped * maxScroll, behavior: "smooth" });
}

export function getActTargetProgress(actIndex: number): number {
  const anchors = [0.0, 0.34, 0.63, 0.94];
  return anchors[clamp(actIndex, 0, anchors.length - 1)] ?? 0;
}

export function computeActiveSection(progress: number): number {
  if (progress < 0.24) return 0;
  if (progress < 0.5) return 1;
  if (progress < 0.76) return 2;
  return 3;
}

export default function SmoothScroll() {
  useEffect(() => {
    const isLowCore =
      typeof navigator !== "undefined" &&
      (navigator.hardwareConcurrency <= 4 || window.innerWidth < 768);
    sceneStore.isLowPower = isLowCore;

    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    sceneStore.prefersReducedMotion = reducedQuery.matches;
    const handleReducedChange = (ev: MediaQueryListEvent) => {
      sceneStore.prefersReducedMotion = ev.matches;
    };
    reducedQuery.addEventListener("change", handleReducedChange);

    const lenis = new Lenis({
      duration: reducedQuery.matches ? 0.01 : 1.25,
      lerp: reducedQuery.matches ? 1 : 0.1,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      orientation: "vertical",
      smoothWheel: !reducedQuery.matches,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.4,
    });
    lenisSingleton = lenis;

    const handleLenisScroll = ({
      progress,
      velocity,
    }: {
      progress: number;
      velocity: number;
    }) => {
      const p = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
      sceneStore.scrollProgress = p;
      sceneStore.scrollVelocity = Number.isFinite(velocity) ? velocity : 0;
      sceneStore.activeSection = computeActiveSection(p);
      ScrollTrigger.update();
    };

    lenis.on("scroll", handleLenisScroll);

    const tickerCallback = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tickerCallback);
    gsap.ticker.lagSmoothing(0);

    const handlePointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = -((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1);
      sceneStore.pointer.x = clamp(nx, -1, 1);
      sceneStore.pointer.y = clamp(ny, -1, 1);
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });

    return () => {
      reducedQuery.removeEventListener("change", handleReducedChange);
      window.removeEventListener("pointermove", handlePointerMove);
      gsap.ticker.remove(tickerCallback);
      lenis.off("scroll", handleLenisScroll);
      lenis.destroy();
      lenisSingleton = null;
    };
  }, []);

  return null;
}
