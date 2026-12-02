import { DevExperienceConfig, DevPresetName } from "./devProfileTypes";

export const DEV_PRESETS: Record<DevPresetName, Omit<DevExperienceConfig, "enabled" | "preset">> = {
  fresh: {
    level: 1,
    totalXp: 0,
    todayXp: 0,
    streakDays: 0,
    scriptPhase: "none",
    completedThroughChapter: 0,
    chapters: {},
    passedPhaseExams: [],
  },
  beginner: {
    level: 2,
    totalXp: 120,
    todayXp: 35,
    streakDays: 2,
    scriptPhase: { completedCount: 2 },
    completedThroughChapter: 0,
    chapters: {},
    passedPhaseExams: [],
  },
  script_exam_ready: {
    level: 2,
    todayXp: 40,
    streakDays: 3,
    scriptPhase: "ready_for_exam",
    completedThroughChapter: 0,
    chapters: {},
    passedPhaseExams: [],
  },
  script_remediation: {
    level: 2,
    todayXp: 35,
    streakDays: 3,
    scriptPhase: "needs_remediation",
    completedThroughChapter: 0,
    chapters: {},
    passedPhaseExams: [],
  },
  script_done: {
    level: 2,
    todayXp: 40,
    streakDays: 3,
    scriptPhase: "all",
    completedThroughChapter: 0,
    chapters: {},
    passedPhaseExams: [],
  },
  mid_phase_1: {
    level: 3,
    todayXp: 55,
    streakDays: 5,
    scriptPhase: "all",
    completedThroughChapter: 2,
    chapters: {
      3: "in_progress",
    },
    passedPhaseExams: [],
  },
  phase_1_done: {
    level: 5,
    todayXp: 65,
    streakDays: 7,
    scriptPhase: "all",
    completedThroughChapter: 4,
    chapters: {},
    passedPhaseExams: [1],
  },
  mid_course: {
    level: 9,
    todayXp: 80,
    streakDays: 14,
    scriptPhase: "all",
    completedThroughChapter: 12,
    chapters: {
      13: "ready_for_exam",
    },
    passedPhaseExams: [1, 2, 3],
  },
  almost_done: {
    level: 15,
    todayXp: 90,
    streakDays: 25,
    scriptPhase: "mastered",
    completedThroughChapter: 23,
    chapters: {
      24: "ready_for_exam",
    },
    passedPhaseExams: [1, 2, 3, 4, 5],
  },
  advanced_all: {
    level: 16,
    todayXp: 100,
    streakDays: 30,
    scriptPhase: "mastered",
    completedThroughChapter: 0,
    chapters: Object.fromEntries(Array.from({ length: 24 }, (_, idx) => [idx + 1, "mastered"])),
    passedPhaseExams: [1, 2, 3, 4, 5, 6],
  },
};

export function isDevPresetName(value: string): value is DevPresetName {
  return Object.prototype.hasOwnProperty.call(DEV_PRESETS, value);
}
