import { ScriptLessonId } from "../features/alphabet/engine/scriptCurriculum";

export type DevApplyMode = "on_change" | "always";

export type DevPresetName =
  | "fresh"
  | "beginner"
  | "script_exam_ready"
  | "script_remediation"
  | "script_done"
  | "mid_phase_1"
  | "phase_1_done"
  | "phase_2_done"
  | "mid_course"
  | "part_2_done"
  | "almost_done"
  | "advanced_all";

export type DevChapterTargetState =
  "upcoming" | "in_progress" | "ready_for_exam" | "needs_remediation" | "passed" | "mastered";

export type DevScriptExamState = "not_taken" | "passed" | "needs_remediation";

export type DevScriptMasteryLevel = "none" | "learning" | "review" | "mastered";

export type DevScriptPhaseConfig =
  | "none"
  | "skip"
  | "ready_for_exam"
  | "needs_remediation"
  | "all"
  | "mastered"
  | {
      completedCount?: number;
      completedIds?: ScriptLessonId[];
      skipped?: boolean;
      examState?: DevScriptExamState;
      mastery?: DevScriptMasteryLevel;
    };

export interface DevExperienceConfig {
  /** Master switch. Keep false in git; enable locally or via EXPO_PUBLIC_DEV_SEED_ENABLED=true. */
  enabled: boolean;
  /**
   * - "on_change" (default): re-seeds only when the resolved config changes (tracks fingerprint in app_meta).
   * - "always": resets user progress to this profile on every app start/reload.
   */
  applyMode?: DevApplyMode;
  /** Optional base preset that individual fields below can override. */
  preset?: DevPresetName;
  /** Target level (>= 1). Converted to minimum XP via totalXpForLevel(level) unless totalXp is set. */
  level?: number;
  /** Exact total XP override (>= 0). Takes precedence over `level`. */
  totalXp?: number;
  /** Today's XP (>= 0, clamped to totalXp). */
  todayXp?: number;
  /** Consecutive active days ending today (>= 0). */
  streakDays?: number;
  /** Alphabet / script phase state (lessons 1..5). */
  scriptPhase?: DevScriptPhaseConfig;
  /** Shorthand: marks chapters 1..N as "passed" (0..24). */
  completedThroughChapter?: number;
  /** Per-chapter state overrides keyed by chapter orderIndex (1..24). */
  chapters?: Record<number, DevChapterTargetState>;
  /**
   * Explicit passed phase exam IDs (1..6).
   * When omitted, automatically derived from phases where all chapters are "passed" or "mastered".
   */
  passedPhaseExams?: number[];
}

export interface ResolvedScriptPhase {
  completedIds: ScriptLessonId[];
  skipped: boolean;
  examState: DevScriptExamState;
  mastery: DevScriptMasteryLevel;
}

export interface ResolvedDevExperienceProfile {
  enabled: boolean;
  applyMode: DevApplyMode;
  preset: DevPresetName | null;
  totalXp: number;
  todayXp: number;
  streakDays: number;
  scriptPhase: ResolvedScriptPhase;
  chapters: Record<number, DevChapterTargetState>;
  passedPhaseExams: number[];
}
