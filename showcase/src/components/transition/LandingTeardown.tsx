"use client";
import { useEffect } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { sceneStore } from "@/state/sceneStore";
import { soundEngine } from "@/utils/soundEngine";

export function LandingTeardown() {
  useEffect(() => {
    return () => {
      ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
      ScrollTrigger.clearScrollMemory();
      Object.assign(sceneStore, {
        scrollProgress: 0,
        smoothProgress: 0,
        scrollVelocity: 0,
        morphProgress: 0,
        activeSection: 0,
        pointer: { x: 0, y: 0 },
        isLoaded: false,
        loadProgress: 0,
        audioEnabled: false,
      });
      soundEngine.dispose();
      document.body.style.overflow = "";
      window.scrollTo(0, 0);
    };
  }, []);
  return null;
}
