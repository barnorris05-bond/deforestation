import type { QuadrantFilter } from "@/data/researchMetrics";

export interface SceneStoreState {
  scrollProgress: number;
  scrollVelocity: number;
  activeSection: number;
  activeQuadrantFilter: QuadrantFilter;
  pointer: { x: number; y: number };
  isLoaded: boolean;
  loadProgress: number;
  isLowPower: boolean;
  audioEnabled: boolean;
  metricsModalOpen: boolean;
  metricsModalTab: "benchmark" | "taxonomy";
}

export const sceneStore: SceneStoreState = {
  scrollProgress: 0,
  scrollVelocity: 0,
  activeSection: 0,
  activeQuadrantFilter: "ALL",
  pointer: { x: 0, y: 0 },
  isLoaded: false,
  loadProgress: 0,
  isLowPower: false,
  audioEnabled: false,
  metricsModalOpen: false,
  metricsModalTab: "benchmark",
};
