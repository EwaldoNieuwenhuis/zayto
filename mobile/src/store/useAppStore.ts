import { create } from "zustand";
import { LevelUpEvent } from "../engine/levels";

export type ScriptDisplayMode = "dual" | "serto_only" | "latin_only";
export type ThemeMode = "light" | "dark";

export interface SyncedUserStats {
  totalXp: number;
  todayXp: number;
  currentStreak: number;
  longestStreak: number;
  lastActiveDateIso: string | null;
}

interface AppState {
  scriptMode: ScriptDisplayMode;
  themeMode: ThemeMode;
  reviewSilentMode: boolean;

  // Persistent stats (always synchronized from SQLite daily_activity)
  totalXp: number;
  todayXp: number;
  dailyGoalXp: number;
  currentStreak: number;
  longestStreak: number;
  lastActiveDateIso: string | null;

  // Global Level-Up celebration queue
  pendingLevelUp: LevelUpEvent | null;
  showLevelUpModal: boolean;

  // Actions
  setReviewSilentMode: (silent: boolean) => void;
  hydrateStatsFromDb: (stats: SyncedUserStats) => void;
  queueLevelUp: (event: LevelUpEvent, showImmediately?: boolean) => void;
  triggerPendingLevelUp: () => void;
  dismissLevelUp: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  scriptMode: "dual",
  themeMode: "light",
  reviewSilentMode: false,

  totalXp: 0,
  todayXp: 0,
  dailyGoalXp: 100,
  currentStreak: 0,
  longestStreak: 0,
  lastActiveDateIso: null,

  pendingLevelUp: null,
  showLevelUpModal: false,

  setReviewSilentMode: (silent) => set({ reviewSilentMode: silent }),

  hydrateStatsFromDb: (stats) =>
    set({
      totalXp: stats.totalXp,
      todayXp: stats.todayXp,
      currentStreak: stats.currentStreak,
      longestStreak: stats.longestStreak,
      lastActiveDateIso: stats.lastActiveDateIso,
    }),

  queueLevelUp: (event, showImmediately = false) =>
    set((state) => {
      const merged: LevelUpEvent = state.pendingLevelUp
        ? {
            fromLevel: state.pendingLevelUp.fromLevel,
            toLevel: Math.max(state.pendingLevelUp.toLevel, event.toLevel),
            tier: event.tier,
            totalXp: event.totalXp,
          }
        : event;
      return {
        pendingLevelUp: merged,
        showLevelUpModal: showImmediately ? true : state.showLevelUpModal,
      };
    }),

  triggerPendingLevelUp: () =>
    set((state) => (state.pendingLevelUp ? { showLevelUpModal: true } : state)),

  dismissLevelUp: () =>
    set({
      pendingLevelUp: null,
      showLevelUpModal: false,
    }),
}));
