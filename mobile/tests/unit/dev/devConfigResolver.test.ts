import {
  computeProfileFingerprint,
  resolveDevExperienceConfig,
} from "../../../src/dev/devConfigResolver";
import { DevExperienceConfig } from "../../../src/dev/devProfileTypes";
import { totalXpForLevel } from "../../../src/engine/levels";

describe("resolveDevExperienceConfig", () => {
  const baseDisabled: DevExperienceConfig = {
    enabled: false,
    applyMode: "on_change",
  };

  test("stays disabled by default when neither config nor env enables it", () => {
    const profile = resolveDevExperienceConfig(baseDisabled, {});
    expect(profile.enabled).toBe(false);
    expect(profile.applyMode).toBe("on_change");
    expect(profile.totalXp).toBe(0);
    expect(profile.chapters).toEqual({});
    expect(profile.passedPhaseExams).toEqual([]);
  });

  test("expands presets cleanly", () => {
    const profile = resolveDevExperienceConfig({ enabled: true, preset: "phase_1_done" }, {});
    expect(profile.enabled).toBe(true);
    expect(profile.preset).toBe("phase_1_done");
    expect(profile.totalXp).toBe(totalXpForLevel(5));
    expect(profile.streakDays).toBe(7);
    expect(profile.scriptPhase.completedIds).toHaveLength(5);
    expect(profile.scriptPhase.skipped).toBe(false);
    expect(profile.scriptPhase.examState).toBe("passed");
    expect(profile.scriptPhase.mastery).toBe("review");
    expect(profile.chapters).toEqual({
      1: "passed",
      2: "passed",
      3: "passed",
      4: "passed",
    });
    expect(profile.passedPhaseExams).toEqual([1]);

    const beginner = resolveDevExperienceConfig({ enabled: true, preset: "beginner" }, {});
    expect(beginner.totalXp).toBe(120);
    expect(beginner.streakDays).toBe(2);
    expect(beginner.scriptPhase).toEqual({
      completedIds: ["script_01_letters_a", "script_02_letters_b"],
      skipped: false,
      examState: "not_taken",
      mastery: "learning",
    });
    expect(beginner.chapters).toEqual({});
    expect(beginner.passedPhaseExams).toEqual([]);

    const scriptExamReady = resolveDevExperienceConfig(
      { enabled: true, preset: "script_exam_ready" },
      {}
    );
    expect(scriptExamReady.scriptPhase.completedIds).toHaveLength(5);
    expect(scriptExamReady.scriptPhase.examState).toBe("not_taken");
    expect(scriptExamReady.scriptPhase.mastery).toBe("learning");
    expect(scriptExamReady.chapters).toEqual({});

    const scriptRemediation = resolveDevExperienceConfig(
      { enabled: true, preset: "script_remediation" },
      {}
    );
    expect(scriptRemediation.scriptPhase.completedIds).toHaveLength(5);
    expect(scriptRemediation.scriptPhase.examState).toBe("needs_remediation");
    expect(scriptRemediation.scriptPhase.mastery).toBe("learning");
    expect(scriptRemediation.chapters).toEqual({});

    const scriptDone = resolveDevExperienceConfig({ enabled: true, preset: "script_done" }, {});
    expect(scriptDone.scriptPhase.completedIds).toHaveLength(5);
    expect(scriptDone.scriptPhase.examState).toBe("passed");
    expect(scriptDone.scriptPhase.mastery).toBe("review");
    expect(scriptDone.chapters).toEqual({});

    const phase2Done = resolveDevExperienceConfig({ enabled: true, preset: "phase_2_done" }, {});
    expect(phase2Done.totalXp).toBe(totalXpForLevel(7));
    expect(phase2Done.streakDays).toBe(10);
    expect(phase2Done.scriptPhase.examState).toBe("passed");
    expect(Object.keys(phase2Done.chapters)).toHaveLength(8);
    expect(phase2Done.chapters[8]).toBe("passed");
    expect(phase2Done.passedPhaseExams).toEqual([1, 2]);

    const part2Done = resolveDevExperienceConfig({ enabled: true, preset: "part_2_done" }, {});
    expect(part2Done.totalXp).toBe(totalXpForLevel(12));
    expect(part2Done.streakDays).toBe(18);
    expect(part2Done.scriptPhase.examState).toBe("passed");
    expect(Object.keys(part2Done.chapters)).toHaveLength(16);
    expect(part2Done.chapters[16]).toBe("passed");
    expect(part2Done.passedPhaseExams).toEqual([1, 2, 3, 4]);

    const almostDone = resolveDevExperienceConfig({ enabled: true, preset: "almost_done" }, {});
    expect(almostDone.totalXp).toBe(totalXpForLevel(15));
    expect(almostDone.streakDays).toBe(25);
    expect(almostDone.scriptPhase.examState).toBe("passed");
    expect(almostDone.scriptPhase.mastery).toBe("mastered");
    expect(almostDone.chapters[23]).toBe("passed");
    expect(almostDone.chapters[24]).toBe("ready_for_exam");
    expect(almostDone.passedPhaseExams).toEqual([1, 2, 3, 4, 5]);
  });

  test("applies precedence: env > fileConfig > preset", () => {
    const fileConfig: DevExperienceConfig = {
      enabled: true,
      preset: "phase_1_done",
      level: 8,
      streakDays: 10,
      chapters: { 5: "in_progress" },
    };

    const profile = resolveDevExperienceConfig(fileConfig, {
      EXPO_PUBLIC_DEV_APPLY_MODE: "always",
      EXPO_PUBLIC_DEV_LEVEL: "12",
      EXPO_PUBLIC_DEV_STREAK_DAYS: "20",
      EXPO_PUBLIC_DEV_SCRIPT_LESSONS: "skip",
      EXPO_PUBLIC_DEV_COMPLETED_THROUGH_CHAPTER: "8",
      EXPO_PUBLIC_DEV_CHAPTER_STATES: "9:ready_for_exam,10:needs_remediation",
    });

    expect(profile.applyMode).toBe("always");
    expect(profile.totalXp).toBe(totalXpForLevel(12));
    expect(profile.streakDays).toBe(20);
    expect(profile.scriptPhase).toEqual({
      completedIds: [],
      skipped: true,
      examState: "passed",
      mastery: "review",
    });
    expect(profile.chapters[1]).toBe("passed");
    expect(profile.chapters[8]).toBe("passed");
    expect(profile.chapters[9]).toBe("ready_for_exam");
    expect(profile.chapters[10]).toBe("needs_remediation");
    // Auto-derived from chapters 1..8 being passed -> Phases 1 and 2
    expect(profile.passedPhaseExams).toEqual([1, 2]);
  });

  test("prefers EXPO_PUBLIC_DEV_TOTAL_XP over EXPO_PUBLIC_DEV_LEVEL", () => {
    const profile = resolveDevExperienceConfig(baseDisabled, {
      EXPO_PUBLIC_DEV_SEED_ENABLED: "true",
      EXPO_PUBLIC_DEV_LEVEL: "10",
      EXPO_PUBLIC_DEV_TOTAL_XP: "777",
      EXPO_PUBLIC_DEV_TODAY_XP: "900",
    });

    expect(profile.enabled).toBe(true);
    expect(profile.totalXp).toBe(777);
    // todayXp is clamped to totalXp
    expect(profile.todayXp).toBe(777);
  });

  test("parses script lesson counts and comma-separated orders/IDs", () => {
    const firstThree = resolveDevExperienceConfig(baseDisabled, {
      EXPO_PUBLIC_DEV_SEED_ENABLED: "1",
      EXPO_PUBLIC_DEV_SCRIPT_LESSONS: "3",
    });
    expect(firstThree.scriptPhase.completedIds).toEqual([
      "script_01_letters_a",
      "script_02_letters_b",
      "script_03_letters_c",
    ]);

    const cherryPicked = resolveDevExperienceConfig(baseDisabled, {
      EXPO_PUBLIC_DEV_SEED_ENABLED: "1",
      EXPO_PUBLIC_DEV_SCRIPT_LESSONS: "1,script_05_vowels_zowe",
    });
    expect(cherryPicked.scriptPhase.completedIds).toEqual([
      "script_01_letters_a",
      "script_05_vowels_zowe",
    ]);
    expect(cherryPicked.scriptPhase.examState).toBe("not_taken");
    expect(cherryPicked.scriptPhase.mastery).toBe("learning");

    const envExamOverride = resolveDevExperienceConfig(baseDisabled, {
      EXPO_PUBLIC_DEV_SEED_ENABLED: "1",
      EXPO_PUBLIC_DEV_SCRIPT_LESSONS: "ready_for_exam",
      EXPO_PUBLIC_DEV_SCRIPT_EXAM: "needs_remediation",
    });
    expect(envExamOverride.scriptPhase.completedIds).toHaveLength(5);
    expect(envExamOverride.scriptPhase.examState).toBe("needs_remediation");
  });

  test("computes identical fingerprints for equivalent profiles and different ones on changes", () => {
    const a = resolveDevExperienceConfig({ enabled: true, preset: "mid_phase_1" }, {});
    const b = resolveDevExperienceConfig(
      { enabled: false },
      { EXPO_PUBLIC_DEV_SEED_ENABLED: "true", EXPO_PUBLIC_DEV_PRESET: "mid_phase_1" }
    );
    const c = resolveDevExperienceConfig({ enabled: true, preset: "mid_phase_1", level: 7 }, {});

    expect(computeProfileFingerprint(a)).toBe(computeProfileFingerprint(b));
    expect(computeProfileFingerprint(a)).not.toBe(computeProfileFingerprint(c));
  });
});
