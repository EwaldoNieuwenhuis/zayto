import { createTestDrizzleDb } from "../../setup/createTestDrizzleDb";
import {
  DevSeedRepository,
  ExamRepository,
  LessonRepository,
  StudyContentRepository,
} from "../../../src/core/db/repositories";
import {
  dailyActivity,
  lessons,
  srsCards,
  srsReviewLogs,
  words,
} from "../../../src/db/schema";
import {
  computeProfileFingerprint,
  resolveDevExperienceConfig,
} from "../../../src/dev/devConfigResolver";
import { resolveLearningProgress } from "../../../src/engine/learningProgress";
import { getLevelProgress, totalXpForLevel } from "../../../src/engine/levels";
import { resolveScriptPhaseSummary } from "../../../src/features/alphabet/engine/scriptCurriculum";

function seedSampleCurriculum(db: any) {
  // Seed 6 lessons (Phase 1: orders 1..4, Phase 2: orders 5..6) with 4 words each
  for (let order = 1; order <= 6; order++) {
    const lessonId = `lesson_${String(order).padStart(2, "0")}`;
    db.insert(lessons)
      .values({
        id: lessonId,
        slug: lessonId,
        titleNl: `Les ${order}`,
        titleSuraytLat: `Darso ${order}`,
        titleSuraytSerto: "ܕܰܪܣܐ",
        locationTheme: "Tur Abdin",
        cefrLevel: "A1",
        orderIndex: order,
        coursePart: 1,
        sourceSection: `1.${order}`,
        descriptionNl: `Beschrijving ${order}`,
      })
      .run();

    for (let w = 1; w <= 4; w++) {
      db.insert(words)
        .values({
          id: `${lessonId}_w${w}`,
          lessonId,
          suraytLat: `word_${order}_${w}`,
          suraytLatSearch: `word_${order}_${w}`,
          suraytSerto: "ܫܠܳܡܐ",
          suraytSertoUnvocalized: "ܫܠܡܐ",
          partOfSpeech: "noun",
          translationNl: `woord ${order}-${w}`,
          translationEn: `word ${order}-${w}`,
          translationDe: `Wort ${order}-${w}`,
          cefrLevel: "A1",
          category: "alledaags",
        })
        .run();
    }
  }
}

describe("DevSeedRepository (in-memory sql.js)", () => {
  test("seeds all chapter states, phase exams, script lessons, and exact XP/level/streak without mutating curriculum", async () => {
    const { db } = await createTestDrizzleDb();
    seedSampleCurriculum(db);

    const devRepo = new DevSeedRepository(db as any);
    const lessonRepo = new LessonRepository(db as any);
    const examRepo = new ExamRepository(db as any);
    const studyRepo = new StudyContentRepository(db as any);

    const profile = resolveDevExperienceConfig(
      {
        enabled: true,
        level: 7,
        todayXp: 50,
        streakDays: 6,
        scriptPhase: { completedCount: 4 },
        chapters: {
          1: "mastered",
          2: "passed",
          3: "passed",
          4: "passed",
          5: "needs_remediation",
          6: "in_progress",
        },
        passedPhaseExams: [1],
      },
      {}
    );
    const fingerprint = computeProfileFingerprint(profile);
    const fixedDate = new Date(2026, 11, 1);

    expect(devRepo.shouldApplyProfile(fingerprint, "on_change")).toBe(true);
    const summary = devRepo.applyProfile(profile, fingerprint, fixedDate);
    expect(summary.applied).toBe(true);
    expect(devRepo.shouldApplyProfile(fingerprint, "on_change")).toBe(false);
    expect(devRepo.shouldApplyProfile(fingerprint, "always")).toBe(true);

    // 1. Static curriculum tables must remain intact
    expect(db.select().from(lessons).all()).toHaveLength(6);
    expect(db.select().from(words).all()).toHaveLength(24);

    // 2. Script milestones
    const scriptSummary = resolveScriptPhaseSummary(
      studyRepo.getScriptLessonProgress(),
      studyRepo.isScriptPhaseSkipped()
    );
    expect(scriptSummary.completedCount).toBe(4);
    expect(scriptSummary.isSkipped).toBe(false);

    // 3. Chapter states & learning progress integration
    const allLessons = lessonRepo.getAllWithProgress();
    const byOrder = new Map(allLessons.map((l) => [l.orderIndex, l]));

    expect(byOrder.get(1)?.chapterState).toBe("passed");
    expect(byOrder.get(1)?.masteredWords).toBe(4);
    expect(byOrder.get(2)?.chapterState).toBe("passed");
    expect(byOrder.get(5)?.chapterState).toBe("needs_remediation");
    expect(byOrder.get(6)?.chapterState).toBe("in_progress");
    expect(byOrder.get(6)?.learnedWords).toBe(2);

    // Mastered words satisfy the >= 3 passed SkillPillar channels gate
    const masteredLogs = db
      .select()
      .from(srsReviewLogs)
      .all()
      .filter((r) => r.itemId === "lesson_01_w1" && r.isCorrect === 1);
    const uniquePillars = new Set(masteredLogs.map((r) => r.skillPillar));
    expect(uniquePillars.size).toBeGreaterThanOrEqual(3);

    // Phase 1 exam passed -> Phase 2 unlocked
    const snapshot = resolveLearningProgress(
      allLessons,
      examRepo.getAllResults(),
      examRepo.getActiveSessionSummaries()
    );
    expect(snapshot.passedPhasesCount).toBe(1);
    expect(snapshot.phases[0].phaseExamPassed).toBe(true);
    expect(snapshot.phases[1].isPhaseUnlocked).toBe(true);

    // 4. Daily activity reconstructs exact totalXp, todayXp, level, and streak days
    const activityRows = db.select().from(dailyActivity).all();
    expect(activityRows).toHaveLength(6);
    const summedXp = activityRows.reduce((acc, r) => acc + r.xpEarned, 0);
    expect(summedXp).toBe(totalXpForLevel(7));
    expect(getLevelProgress(summedXp).level).toBe(7);

    const todayRow = activityRows.find((r) => r.dateIso === "2026-12-01");
    expect(todayRow?.xpEarned).toBe(50);
  });

  test("fresh preset clears previous progress completely", async () => {
    const { db } = await createTestDrizzleDb();
    seedSampleCurriculum(db);

    const devRepo = new DevSeedRepository(db as any);

    const seeded = resolveDevExperienceConfig({ enabled: true, preset: "phase_1_done" }, {});
    devRepo.applyProfile(seeded, computeProfileFingerprint(seeded));
    expect(db.select().from(srsCards).all().length).toBeGreaterThan(0);

    const fresh = resolveDevExperienceConfig({ enabled: true, preset: "fresh" }, {});
    devRepo.applyProfile(fresh, computeProfileFingerprint(fresh));
    expect(db.select().from(srsCards).all()).toHaveLength(0);
    expect(db.select().from(srsReviewLogs).all()).toHaveLength(0);
    expect(db.select().from(dailyActivity).all()).toHaveLength(0);
  });
});
