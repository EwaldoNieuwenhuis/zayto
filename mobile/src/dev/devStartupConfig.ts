import { DevExperienceConfig } from "./devProfileTypes";

/**
 * Developer-only startup experience profile (executed strictly in `__DEV__`).
 *
 * Set `enabled: true` here, or configure via `mobile/.env.local` using `EXPO_PUBLIC_DEV_*`
 * environment variables (see `mobile/.env.example`). Environment variables override values here.
 *
 * Available presets:
 *   - "fresh"        : Level 1, 0 XP, 0 streak, nothing started
 *   - "beginner"     : Level 2, 120 XP, 2d streak, 2/5 script lessons, Chapter 1 in progress
 *   - "script_done"  : Level 2, 3d streak, all 5 script lessons done, ready for Chapter 1
 *   - "mid_phase_1"  : Level 3, 5d streak, Chapters 1-2 passed, Chapter 3 in progress
 *   - "phase_1_done" : Level 5, 7d streak, Chapters 1-4 + Phase 1 exam passed (Phase 2 unlocked)
 *   - "mid_course"   : Level 9, 14d streak, Chapters 1-12 + Phases 1-3 passed, Chapter 13 ready
 *   - "almost_done"  : Level 15, 25d streak, Chapters 1-23 + Phases 1-5 passed, Chapter 24 ready
 *   - "advanced_all" : Level 16, 30d streak, all 24 chapters mastered + all 6 phase exams passed
 *
 * Example configurations:
 *
 * 1) Quick preset:
 *    { enabled: true, preset: "phase_1_done" }
 *
 * 2) Granular custom state:
 *    {
 *      enabled: true,
 *      applyMode: "on_change", // or "always" to reset on every reload
 *      level: 8,
 *      streakDays: 10,
 *      scriptPhase: "all",
 *      completedThroughChapter: 6,
 *      chapters: { 7: "in_progress", 8: "ready_for_exam" },
 *      passedPhaseExams: [1],
 *    }
 */
export const DEV_STARTUP_CONFIG: DevExperienceConfig = {
  enabled: true,
  applyMode: "on_change", // zet op "always" als je bij elke reload opnieuw wilt resetten
  preset: "fresh",
};
