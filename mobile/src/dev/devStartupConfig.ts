import { DevExperienceConfig } from "./devProfileTypes";

/**
 * Developer-only startup experience profile (executed strictly in `__DEV__`).
 *
 * Set `enabled: true` here, or configure via `mobile/.env.local` using `EXPO_PUBLIC_DEV_*`
 * environment variables (see `mobile/.env.example`). Environment variables override values here.
 *
 * Available presets:
 *   - "fresh"              : Level 1, 0 XP, 0 streak, nothing started
 *   - "beginner"           : Level 2, 120 XP, 2d streak, 2/5 script lessons (15 base letters in SRS), Part 2 locked
 *   - "script_exam_ready"  : Level 2, 3d streak, 5/5 script lessons done, ready for Fasetoets 1 (Part 2 locked)
 *   - "script_remediation" : Level 2, 3d streak, 5/5 script lessons done, Fasetoets 1 failed (remediation required)
 *   - "script_done"        : Level 2, 3d streak, 5/5 script lessons + Fasetoets 1 passed, Chapter 1 unlocked
 *   - "mid_phase_1"        : Level 3, 5d streak, Script + Chapters 1-2 passed, Chapter 3 in progress
 *   - "phase_1_done"       : Level 5, 7d streak, Deel 1 + UI Fase 2 (Basis, Ch 1-4) passed, UI Fase 3 unlocked
 *   - "phase_2_done"       : Level 7, 10d streak, Deel 1 + UI Fases 2-3 (Ch 1-8) passed, UI Fase 4 unlocked
 *   - "mid_course"         : Level 9, 14d streak, Deel 1 + UI Fases 2-4 (Ch 1-12) passed, Ch 13 ready
 *   - "part_2_done"        : Level 12, 18d streak, Deel 1 + full Deel 2 (Basiscursus, Ch 1-16, Fases 2-5) passed, Deel 3 unlocked
 *   - "almost_done"        : Level 15, 25d streak, Script mastered + Chapters 1-23 + Phases 1-5 passed, Chapter 24 ready
 *   - "advanced_all"       : Level 16, 30d streak, Script + all 24 chapters mastered + all phase exams passed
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
  applyMode: "always", // set to "always" to reset on every reload
  preset: "part_2_done",
};
