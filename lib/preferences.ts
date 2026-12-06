import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_VISION_TASKS } from "@/lib/vision";

export type Accent = "emerald" | "blue" | "violet" | "amber" | "white";

export const ACCENT_COLORS: Record<Accent, string> = {
  emerald: "#10b981",
  blue: "#3b82f6",
  violet: "#8b5cf6",
  amber: "#f59e0b",
  white: "#f5f5f5",
};

interface PreferencesState {
  accent: Accent;
  reduceMotion: boolean;
  compact: boolean;
  visionTasks: string[];
  unloadVisionAfterUse: boolean;
  setAccent: (accent: Accent) => void;
  setReduceMotion: (reduceMotion: boolean) => void;
  setCompact: (compact: boolean) => void;
  setVisionTasks: (tasks: string[]) => void;
  setUnloadVisionAfterUse: (value: boolean) => void;
}

export const usePreferences = create<PreferencesState>()(
  persist(
    (set) => ({
      accent: "emerald",
      reduceMotion: false,
      compact: false,
      visionTasks: DEFAULT_VISION_TASKS,
      unloadVisionAfterUse: false,
      setAccent: (accent) => set({ accent }),
      setReduceMotion: (reduceMotion) => set({ reduceMotion }),
      setCompact: (compact) => set({ compact }),
      setVisionTasks: (visionTasks) => set({ visionTasks }),
      setUnloadVisionAfterUse: (unloadVisionAfterUse) => set({ unloadVisionAfterUse }),
    }),
    { name: "odm-preferences" },
  ),
);
