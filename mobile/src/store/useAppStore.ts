import { create } from "zustand";
import { LevelUpEvent } from "../engine/levels";

export type ScriptDisplayMode = "dual" | "serto_only" | "latin_only";
export type TranslationLanguage = "nl" | "en" | "de";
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
  showVocalizedSerto: boolean;
  uiLanguage: TranslationLanguage;
  themeMode: ThemeMode;

  // Permanente stats (altijd gesynchroniseerd vanuit SQLite daily_activity)
  totalXp: number;
  todayXp: number;
  dailyGoalXp: number;
  currentStreak: number;
  longestStreak: number;
  lastActiveDateIso: string | null;

  // Globale Level-Up viering queue
  pendingLevelUp: LevelUpEvent | null;
  showLevelUpModal: boolean;

  // Actions
  setScriptMode: (mode: ScriptDisplayMode) => void;
  cycleScriptMode: () => void;
  toggleVocalizedSerto: () => void;
  setUiLanguage: (lang: TranslationLanguage) => void;
  toggleThemeMode: () => void;
  hydrateStatsFromDb: (stats: SyncedUserStats) => void;
  addXpAndRegisterActivity: (earnedXp: number, todayIso: string) => void;
  queueLevelUp: (event: LevelUpEvent, showImmediately?: boolean) => void;
  triggerPendingLevelUp: () => void;
  dismissLevelUp: () => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  scriptMode: "dual",
  showVocalizedSerto: true,
  uiLanguage: "nl",
  themeMode: "light",

  totalXp: 0,
  todayXp: 0,
  dailyGoalXp: 100,
  currentStreak: 0,
  longestStreak: 0,
  lastActiveDateIso: null,

  pendingLevelUp: null,
  showLevelUpModal: false,

  setScriptMode: (mode) => set({ scriptMode: mode }),

  cycleScriptMode: () => {
    const order: ScriptDisplayMode[] = ["dual", "serto_only", "latin_only"];
    const nextIndex = (order.indexOf(get().scriptMode) + 1) % order.length;
    set({ scriptMode: order[nextIndex] });
  },

  toggleVocalizedSerto: () =>
    set((state) => ({ showVocalizedSerto: !state.showVocalizedSerto })),

  setUiLanguage: (lang) => set({ uiLanguage: lang }),

  toggleThemeMode: () =>
    set((state) => ({
      themeMode: state.themeMode === "light" ? "dark" : "light",
    })),

  hydrateStatsFromDb: (stats) =>
    set({
      totalXp: stats.totalXp,
      todayXp: stats.todayXp,
      currentStreak: stats.currentStreak,
      longestStreak: stats.longestStreak,
      lastActiveDateIso: stats.lastActiveDateIso,
    }),

  addXpAndRegisterActivity: (earnedXp, todayIso) => {
    const state = get();
    const isSameDay = state.lastActiveDateIso === todayIso;
    set({
      totalXp: state.totalXp + earnedXp,
      todayXp: isSameDay ? state.todayXp + earnedXp : earnedXp,
      lastActiveDateIso: todayIso,
    });
  },

  queueLevelUp: (event, showImmediately = false) =>
    set((state) => {
      // Behoud het laagste fromLevel en hoogste toLevel als er meerdere levels in één sessie zijn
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
    set((state) =>
      state.pendingLevelUp ? { showLevelUpModal: true } : state
    ),

  dismissLevelUp: () =>
    set({
      pendingLevelUp: null,
      showLevelUpModal: false,
    }),
}));
