import { create } from "zustand";

interface TransitionState {
  color: string | null;
  cover: (color: string) => void;
  reveal: () => void;
}

export const useTransitionStore = create<TransitionState>()((set) => ({
  color: null,
  cover: (color) => set({ color }),
  reveal: () => set({ color: null }),
}));
