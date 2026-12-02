import { devSeedRepository, DevSeedApplySummary } from "../core/db/repositories";
import { getLevelProgress } from "../engine/levels";
import { computeProfileFingerprint, resolveDevExperienceConfig } from "./devConfigResolver";
import { DEV_STARTUP_CONFIG } from "./devStartupConfig";

/**
 * Applies the configured developer experience profile on app startup.
 * Strictly guarded by `__DEV__` so release builds never mutate learner state.
 */
export function applyDevExperienceOnStartup(): DevSeedApplySummary | null {
  if (typeof __DEV__ === "undefined" || !__DEV__) {
    return null;
  }

  const profile = resolveDevExperienceConfig(DEV_STARTUP_CONFIG, process.env);
  if (!profile.enabled) {
    return null;
  }

  const fingerprint = computeProfileFingerprint(profile);
  if (!devSeedRepository.shouldApplyProfile(fingerprint, profile.applyMode)) {
    return null;
  }

  const summary = devSeedRepository.applyProfile(profile, fingerprint);
  const levelProg = getLevelProgress(summary.totalXp);

  console.info(
    `[DevSeed] Applied profile (preset=${profile.preset ?? "custom"}, mode=${profile.applyMode}, ` +
      `level=${levelProg.level}, xp=${summary.totalXp}, streak=${summary.streakDays}d, ` +
      `script=${summary.scriptPhaseSkipped ? "skipped" : `${summary.scriptLessonsCompleted}/5`}, ` +
      `scriptExam=${summary.scriptExamState}, scriptCards=${summary.seededScriptCardsCount}, ` +
      `chapters=${summary.passedChaptersCount} passed / ${summary.seededChaptersCount} seeded, ` +
      `phases=${summary.passedPhasesCount} passed)`
  );

  return summary;
}
