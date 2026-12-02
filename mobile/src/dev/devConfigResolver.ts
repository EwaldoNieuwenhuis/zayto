import { totalXpForLevel } from "../engine/levels";
import { LEARNING_PHASES } from "../engine/learningPathMeta";
import { SCRIPT_LESSONS, ScriptLessonId } from "../features/alphabet/engine/scriptCurriculum";
import { DEV_PRESETS, isDevPresetName } from "./devPresets";
import {
  DevApplyMode,
  DevChapterTargetState,
  DevExperienceConfig,
  DevPresetName,
  DevScriptExamState,
  DevScriptMasteryLevel,
  DevScriptPhaseConfig,
  ResolvedDevExperienceProfile,
  ResolvedScriptPhase,
} from "./devProfileTypes";

export type DevEnvRecord = Record<string, string | undefined>;

const VALID_CHAPTER_STATES = new Set<DevChapterTargetState>([
  "upcoming",
  "in_progress",
  "ready_for_exam",
  "needs_remediation",
  "passed",
  "mastered",
]);

const VALID_SCRIPT_IDS = new Set<string>(SCRIPT_LESSONS.map((l) => l.id));
const ALL_SCRIPT_IDS: ScriptLessonId[] = SCRIPT_LESSONS.map((l) => l.id);

function parseOptionalBool(raw: string | undefined): boolean | undefined {
  if (raw === undefined) return undefined;
  const norm = raw.trim().toLowerCase();
  if (norm === "true" || norm === "1" || norm === "yes") return true;
  if (norm === "false" || norm === "0" || norm === "no") return false;
  return undefined;
}

function parseOptionalInt(raw: string | undefined): number | undefined {
  if (raw === undefined || raw.trim() === "") return undefined;
  const n = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(n) ? n : undefined;
}

function parseOptionalApplyMode(raw: string | undefined): DevApplyMode | undefined {
  if (!raw) return undefined;
  const norm = raw.trim().toLowerCase();
  if (norm === "always" || norm === "on_change") return norm;
  return undefined;
}

function parseOptionalScriptExamState(raw: string | undefined): DevScriptExamState | undefined {
  if (!raw) return undefined;
  const norm = raw.trim().toLowerCase();
  if (norm === "not_taken" || norm === "passed" || norm === "needs_remediation") {
    return norm;
  }
  return undefined;
}

function defaultScriptMastery(
  completedCount: number,
  skipped: boolean,
  examState: DevScriptExamState
): DevScriptMasteryLevel {
  if (skipped || examState === "passed") return "review";
  if (completedCount > 0) return "learning";
  return "none";
}

function normalizeScriptPhase(config: DevScriptPhaseConfig | undefined): ResolvedScriptPhase {
  if (!config || config === "none") {
    return { completedIds: [], skipped: false, examState: "not_taken", mastery: "none" };
  }
  if (config === "skip") {
    return { completedIds: [], skipped: true, examState: "passed", mastery: "review" };
  }
  if (config === "ready_for_exam") {
    return {
      completedIds: [...ALL_SCRIPT_IDS],
      skipped: false,
      examState: "not_taken",
      mastery: "learning",
    };
  }
  if (config === "needs_remediation") {
    return {
      completedIds: [...ALL_SCRIPT_IDS],
      skipped: false,
      examState: "needs_remediation",
      mastery: "learning",
    };
  }
  if (config === "all") {
    return {
      completedIds: [...ALL_SCRIPT_IDS],
      skipped: false,
      examState: "passed",
      mastery: "review",
    };
  }
  if (config === "mastered") {
    return {
      completedIds: [...ALL_SCRIPT_IDS],
      skipped: false,
      examState: "passed",
      mastery: "mastered",
    };
  }

  const skipped = Boolean(config.skipped);
  let completedIds: ScriptLessonId[] = [];
  if (Array.isArray(config.completedIds)) {
    const valid = config.completedIds.filter((id) => VALID_SCRIPT_IDS.has(id));
    completedIds = ALL_SCRIPT_IDS.filter((id) => valid.includes(id));
  } else if (typeof config.completedCount === "number") {
    const clamped = Math.max(0, Math.min(ALL_SCRIPT_IDS.length, Math.floor(config.completedCount)));
    completedIds = ALL_SCRIPT_IDS.slice(0, clamped);
  }

  const examState: DevScriptExamState =
    config.examState ?? (skipped ? "passed" : "not_taken");
  const mastery: DevScriptMasteryLevel =
    config.mastery ?? defaultScriptMastery(completedIds.length, skipped, examState);

  return { completedIds, skipped, examState, mastery };
}

function parseEnvScriptLessons(raw: string | undefined): ResolvedScriptPhase | undefined {
  if (raw === undefined || raw.trim() === "") return undefined;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "none" || trimmed === "0") {
    return { completedIds: [], skipped: false, examState: "not_taken", mastery: "none" };
  }
  if (trimmed === "skip" || trimmed === "skipped") {
    return { completedIds: [], skipped: true, examState: "passed", mastery: "review" };
  }
  if (trimmed === "ready_for_exam") {
    return {
      completedIds: [...ALL_SCRIPT_IDS],
      skipped: false,
      examState: "not_taken",
      mastery: "learning",
    };
  }
  if (trimmed === "needs_remediation") {
    return {
      completedIds: [...ALL_SCRIPT_IDS],
      skipped: false,
      examState: "needs_remediation",
      mastery: "learning",
    };
  }
  if (trimmed === "all" || trimmed === "passed") {
    return {
      completedIds: [...ALL_SCRIPT_IDS],
      skipped: false,
      examState: "passed",
      mastery: "review",
    };
  }
  if (trimmed === "mastered") {
    return {
      completedIds: [...ALL_SCRIPT_IDS],
      skipped: false,
      examState: "passed",
      mastery: "mastered",
    };
  }

  // Single integer 1..5 means first N script lessons completed
  if (/^\d+$/.test(trimmed)) {
    const count = Math.max(0, Math.min(ALL_SCRIPT_IDS.length, Number.parseInt(trimmed, 10)));
    return {
      completedIds: ALL_SCRIPT_IDS.slice(0, count),
      skipped: false,
      examState: "not_taken",
      mastery: count > 0 ? "learning" : "none",
    };
  }

  // Comma-separated list of orders ("1,2,4") or lesson IDs ("script_01_letters_a,script_05_vowels_zowe")
  const tokens = raw
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const picked = new Set<ScriptLessonId>();
  for (const token of tokens) {
    if (VALID_SCRIPT_IDS.has(token)) {
      picked.add(token as ScriptLessonId);
      continue;
    }
    const orderNum = Number.parseInt(token, 10);
    if (Number.isFinite(orderNum)) {
      const match = SCRIPT_LESSONS.find((l) => l.order === orderNum);
      if (match) picked.add(match.id);
    }
  }
  const completedIds = ALL_SCRIPT_IDS.filter((id) => picked.has(id));
  return {
    completedIds,
    skipped: false,
    examState: "not_taken",
    mastery: completedIds.length > 0 ? "learning" : "none",
  };
}

function buildChapterRange(completedThrough: number): Record<number, DevChapterTargetState> {
  const clamped = Math.max(0, Math.min(24, Math.floor(completedThrough)));
  const map: Record<number, DevChapterTargetState> = {};
  for (let order = 1; order <= clamped; order++) {
    map[order] = "passed";
  }
  return map;
}

function parseEnvChapterStates(raw: string | undefined): Record<number, DevChapterTargetState> {
  const result: Record<number, DevChapterTargetState> = {};
  if (!raw || !raw.trim()) return result;
  for (const part of raw.split(",")) {
    const [orderStr, stateStr] = part.split(":").map((s) => s.trim());
    const order = Number.parseInt(orderStr ?? "", 10);
    const state = stateStr as DevChapterTargetState;
    if (Number.isFinite(order) && order >= 1 && order <= 24 && VALID_CHAPTER_STATES.has(state)) {
      result[order] = state;
    }
  }
  return result;
}

function parseEnvPhaseList(raw: string | undefined): number[] | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed.toLowerCase() === "none") return [];
  const validIds = new Set(LEARNING_PHASES.map((p) => p.id));
  const ids = new Set<number>();
  for (const token of trimmed.split(",")) {
    const n = Number.parseInt(token.trim(), 10);
    if (Number.isFinite(n) && validIds.has(n)) {
      ids.add(n);
    }
  }
  return Array.from(ids).sort((a, b) => a - b);
}

function derivePassedPhasesFromChapters(chapters: Record<number, DevChapterTargetState>): number[] {
  const passed: number[] = [];
  for (const phase of LEARNING_PHASES) {
    let allPassed = true;
    for (let order = phase.minOrder; order <= phase.maxOrder; order++) {
      const state = chapters[order];
      if (state !== "passed" && state !== "mastered") {
        allPassed = false;
        break;
      }
    }
    if (allPassed) {
      passed.push(phase.id);
    }
  }
  return passed;
}

function cleanChaptersMap(
  chapters: Record<number, DevChapterTargetState>
): Record<number, DevChapterTargetState> {
  const cleaned: Record<number, DevChapterTargetState> = {};
  const keys = Object.keys(chapters)
    .map(Number)
    .filter((k) => Number.isFinite(k) && k >= 1 && k <= 24)
    .sort((a, b) => a - b);
  for (const order of keys) {
    const state = chapters[order];
    if (state && state !== "upcoming" && VALID_CHAPTER_STATES.has(state)) {
      cleaned[order] = state;
    }
  }
  return cleaned;
}

/**
 * Merges preset defaults, `devStartupConfig.ts`, and `EXPO_PUBLIC_DEV_*` environment variables
 * into a fully normalized profile. Precedence: env > fileConfig > preset > safe defaults.
 */
export function resolveDevExperienceConfig(
  fileConfig: DevExperienceConfig,
  env: DevEnvRecord = process.env
): ResolvedDevExperienceProfile {
  const envEnabled = parseOptionalBool(env.EXPO_PUBLIC_DEV_SEED_ENABLED);
  const enabled = envEnabled ?? Boolean(fileConfig.enabled);

  const envApplyMode = parseOptionalApplyMode(env.EXPO_PUBLIC_DEV_APPLY_MODE);
  const applyMode: DevApplyMode = envApplyMode ?? fileConfig.applyMode ?? "on_change";

  const envPresetRaw = env.EXPO_PUBLIC_DEV_PRESET?.trim().toLowerCase();
  const presetName: DevPresetName | null =
    envPresetRaw && isDevPresetName(envPresetRaw)
      ? envPresetRaw
      : fileConfig.preset && isDevPresetName(fileConfig.preset)
        ? fileConfig.preset
        : null;

  const presetBase = presetName ? DEV_PRESETS[presetName] : null;

  // XP & Level resolution: env totalXp > env level > file totalXp > file level > preset totalXp > preset level > 0
  const envTotalXp = parseOptionalInt(env.EXPO_PUBLIC_DEV_TOTAL_XP);
  const envLevel = parseOptionalInt(env.EXPO_PUBLIC_DEV_LEVEL);

  let totalXp = 0;
  if (envTotalXp !== undefined) {
    totalXp = Math.max(0, envTotalXp);
  } else if (envLevel !== undefined) {
    totalXp = totalXpForLevel(envLevel);
  } else if (typeof fileConfig.totalXp === "number") {
    totalXp = Math.max(0, Math.floor(fileConfig.totalXp));
  } else if (typeof fileConfig.level === "number") {
    totalXp = totalXpForLevel(fileConfig.level);
  } else if (typeof presetBase?.totalXp === "number") {
    totalXp = Math.max(0, Math.floor(presetBase.totalXp));
  } else if (typeof presetBase?.level === "number") {
    totalXp = totalXpForLevel(presetBase.level);
  }

  // Streak days
  const envStreak = parseOptionalInt(env.EXPO_PUBLIC_DEV_STREAK_DAYS);
  const streakDays = Math.max(
    0,
    Math.floor(envStreak ?? fileConfig.streakDays ?? presetBase?.streakDays ?? 0)
  );

  // Today XP
  const envTodayXp = parseOptionalInt(env.EXPO_PUBLIC_DEV_TODAY_XP);
  const rawTodayXp =
    envTodayXp ??
    fileConfig.todayXp ??
    presetBase?.todayXp ??
    (streakDays > 0 ? Math.min(60, totalXp) : 0);
  const todayXp = Math.max(0, Math.min(totalXp, Math.floor(rawTodayXp)));

  // Script phase
  const envScript = parseEnvScriptLessons(env.EXPO_PUBLIC_DEV_SCRIPT_LESSONS);
  const envScriptExam = parseOptionalScriptExamState(env.EXPO_PUBLIC_DEV_SCRIPT_EXAM);
  const baseScriptPhase =
    envScript ?? normalizeScriptPhase(fileConfig.scriptPhase ?? presetBase?.scriptPhase);
  const scriptPhase: ResolvedScriptPhase = envScriptExam
    ? {
        ...baseScriptPhase,
        examState: envScriptExam,
        mastery:
          baseScriptPhase.mastery === "none"
            ? defaultScriptMastery(
                baseScriptPhase.completedIds.length,
                baseScriptPhase.skipped,
                envScriptExam
              )
            : baseScriptPhase.mastery,
      }
    : baseScriptPhase;

  // Chapters
  let chapters: Record<number, DevChapterTargetState> = {};
  if (presetBase?.completedThroughChapter) {
    chapters = { ...chapters, ...buildChapterRange(presetBase.completedThroughChapter) };
  }
  if (presetBase?.chapters) {
    chapters = { ...chapters, ...presetBase.chapters };
  }
  if (typeof fileConfig.completedThroughChapter === "number") {
    chapters = buildChapterRange(fileConfig.completedThroughChapter);
  }
  if (fileConfig.chapters) {
    chapters = { ...chapters, ...fileConfig.chapters };
  }
  const envCompletedThrough = parseOptionalInt(env.EXPO_PUBLIC_DEV_COMPLETED_THROUGH_CHAPTER);
  if (envCompletedThrough !== undefined) {
    chapters = buildChapterRange(envCompletedThrough);
  }
  const envChapterOverrides = parseEnvChapterStates(env.EXPO_PUBLIC_DEV_CHAPTER_STATES);
  chapters = cleanChaptersMap({ ...chapters, ...envChapterOverrides });

  // Phase exams
  const envPassedPhases = parseEnvPhaseList(env.EXPO_PUBLIC_DEV_PASSED_PHASES);
  const validPhaseIds = new Set(LEARNING_PHASES.map((p) => p.id));
  let passedPhaseExams: number[];
  if (envPassedPhases !== undefined) {
    passedPhaseExams = envPassedPhases;
  } else if (Array.isArray(fileConfig.passedPhaseExams)) {
    passedPhaseExams = Array.from(
      new Set(fileConfig.passedPhaseExams.filter((id) => validPhaseIds.has(id)))
    ).sort((a, b) => a - b);
  } else {
    passedPhaseExams = derivePassedPhasesFromChapters(chapters);
  }

  return {
    enabled,
    applyMode,
    preset: presetName,
    totalXp,
    todayXp,
    streakDays,
    scriptPhase,
    chapters,
    passedPhaseExams,
  };
}

/**
 * Produces a deterministic fingerprint string for `applyMode: "on_change"`.
 */
export function computeProfileFingerprint(profile: ResolvedDevExperienceProfile): string {
  return JSON.stringify({
    preset: profile.preset,
    totalXp: profile.totalXp,
    todayXp: profile.todayXp,
    streakDays: profile.streakDays,
    scriptPhase: profile.scriptPhase,
    chapters: profile.chapters,
    passedPhaseExams: profile.passedPhaseExams,
  });
}
