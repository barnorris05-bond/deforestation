import type { QuadrantFilter } from "@/data/researchMetrics";

export type ScrollytellingMode = "orbital-terrain-morph";

export interface SceneStoreState {
  mode: ScrollytellingMode;
  scrollProgress: number;
  smoothProgress: number;
  scrollVelocity: number;
  morphProgress: number;
  activeSection: number;
  activeQuadrantFilter: QuadrantFilter;
  pointer: { x: number; y: number };
  isLoaded: boolean;
  loadProgress: number;
  isLowPower: boolean;
  prefersReducedMotion: boolean;
  audioEnabled: boolean;
  metricsModalOpen: boolean;
  metricsModalTab: "benchmark" | "taxonomy";
}

export const sceneStore: SceneStoreState = {
  mode: "orbital-terrain-morph",
  scrollProgress: 0,
  smoothProgress: 0,
  scrollVelocity: 0,
  morphProgress: 0,
  activeSection: 0,
  activeQuadrantFilter: "ALL",
  pointer: { x: 0, y: 0 },
  isLoaded: false,
  loadProgress: 0,
  isLowPower: false,
  prefersReducedMotion: false,
  audioEnabled: false,
  metricsModalOpen: false,
  metricsModalTab: "benchmark",
};
