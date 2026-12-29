import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { BadgeKey } from "@/config/navigationConfig";

export type AppTheme = "orbital" | "editorial";

interface AppState {
  sidebarCollapsed: boolean;
  mobileNavOpen: boolean;
  paletteOpen: boolean;
  theme: AppTheme;
  badges: Record<BadgeKey, number>;
  toggleSidebar: () => void;
  setMobileNav: (open: boolean) => void;
  setPalette: (open: boolean) => void;
  toggleTheme: () => void;
  setBadge: (key: BadgeKey, value: number) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      mobileNavOpen: false,
      paletteOpen: false,
      theme: "editorial",
      badges: { openAlerts: 0, activeRuns: 0, tier1Signals: 0 },
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setMobileNav: (mobileNavOpen) => set({ mobileNavOpen }),
      setPalette: (paletteOpen) => set({ paletteOpen }),
      toggleTheme: () => set((s) => ({ theme: s.theme === "orbital" ? "editorial" : "orbital" })),
      setBadge: (key, value) => set((s) => ({ badges: { ...s.badges, [key]: value } })),
    }),
    {
      name: "bp-app-ui-v2",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ sidebarCollapsed: s.sidebarCollapsed, theme: s.theme }),
      skipHydration: true,
    },
  ),
);
