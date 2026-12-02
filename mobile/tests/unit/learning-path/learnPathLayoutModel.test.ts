import { ExamResultRow, LessonWithProgress } from "../../../src/core/db/repositories";
import { resolveLearningProgress } from "../../../src/engine/learningProgress";
import {
  resolveScriptPhaseSummary,
  ScriptPhaseSummary,
} from "../../../src/features/alphabet/engine/scriptCurriculum";
import { SCRIPT_PHASE_EXAM_KEY } from "../../../src/features/alphabet/engine/scriptExamEngine";
import {
  buildCurriculumParts,
  buildLearnPathHeaderSubtitle,
  buildPartMilestoneSubtitle,
  getActiveJumpTarget,
  shouldCollapsePartByDefault,
  shouldCollapsePhaseByDefault,
} from "../../../src/features/learning-path/engine/learnPathLayoutModel";

const FORBIDDEN_UI_CHARS = /[\u00B7\u2014]/;

function makeLesson(
  orderIndex: number,
  overrides: Partial<LessonWithProgress> = {}
): LessonWithProgress {
  return {
    id: `lesson_${orderIndex}`,
    slug: `les-${orderIndex}`,
    orderIndex,
    titleNl: `Les ${orderIndex}`,
    titleSuraytSerto: "ܫܠܳܡܳܐ",
    titleSuraytLat: "shlomo",
    locationTheme: "Midyat",
    cefrLevel: orderIndex <= 8 ? "A1" : orderIndex <= 16 ? "A2" : "B1",
    coursePart: orderIndex <= 16 ? 1 : 2,
    sourceSection: orderIndex <= 16 ? `1.${orderIndex}` : `2.${orderIndex - 16}`,
    descriptionNl: "Testles",
    totalWords: 16,
    learnedWords: 0,
    masteredWords: 0,
    progressPercent: 0,
    examPassed: false,
    bestExamScore: null,
    needsRemediation: false,
    chapterState: "upcoming",
    ...overrides,
  };
}

function makeAll24Lessons(passedUpTo: number): LessonWithProgress[] {
  return Array.from({ length: 24 }, (_, idx) => {
    const order = idx + 1;
    if (order <= passedUpTo) {
      return makeLesson(order, {
        learnedWords: 16,
        progressPercent: 100,
        examPassed: true,
        bestExamScore: 92,
        chapterState: "passed",
      });
    }
    return makeLesson(order);
  });
}

function makePassedPhaseExams(upToPhaseId: number): Record<string, ExamResultRow> {
  const results: Record<string, ExamResultRow> = {};
  for (let phaseId = 1; phaseId <= upToPhaseId; phaseId++) {
    results[`phase_${phaseId}`] = {
      examKey: `phase_${phaseId}`,
      examType: "phase",
      bestScore: 90,
      passed: true,
      attempts: 1,
      needsRemediation: false,
      remediationWordIds: [],
      passedAt: 1000,
    };
  }
  return results;
}

function makeScriptSummary(passed: boolean): ScriptPhaseSummary {
  const exam: ExamResultRow | null = passed
    ? {
        examKey: SCRIPT_PHASE_EXAM_KEY,
        examType: "phase",
        bestScore: 92,
        passed: true,
        attempts: 1,
        needsRemediation: false,
        remediationWordIds: [],
        passedAt: 1000,
      }
    : null;
  return resolveScriptPhaseSummary({}, false, exam);
}

describe("learnPathLayoutModel", () => {
  it("groups phases into Part 2 (4 phases) and Part 3 (2 phases) and marks Part 2 fully passed at chapter 17", () => {
    const script = makeScriptSummary(true);
    const snapshot = resolveLearningProgress(
      makeAll24Lessons(16),
      makePassedPhaseExams(4),
      [],
      Date.now(),
      script
    );

    const parts = buildCurriculumParts(snapshot);
    expect(parts).toHaveLength(2);

    const part2 = parts[0];
    const part3 = parts[1];

    expect(part2.partNumber).toBe(2);
    expect(part2.phases).toHaveLength(4);
    expect(part2.passedChapters).toBe(16);
    expect(part2.totalChapters).toBe(16);
    expect(part2.passedPhaseExams).toBe(4);
    expect(part2.totalPhaseExams).toBe(4);
    expect(part2.isFullyPassed).toBe(true);
    expect(part2.hasActiveTarget).toBe(false);
    expect(part2.averageScore).toBe(92);
    expect(shouldCollapsePartByDefault(part2)).toBe(true);

    expect(part3.partNumber).toBe(3);
    expect(part3.phases).toHaveLength(2);
    expect(part3.isFullyPassed).toBe(false);
    expect(part3.isUnlocked).toBe(true);
    expect(part3.hasActiveTarget).toBe(true);
    expect(shouldCollapsePartByDefault(part3)).toBe(false);

    const milestone = buildPartMilestoneSubtitle(part2);
    expect(milestone).toBe("16/16 hoofdstukken, gem. 92%");
    expect(milestone).not.toMatch(FORBIDDEN_UI_CHARS);
  });

  it("does not collapse Part 2 if Fasetoets 5 is still pending", () => {
    const script = makeScriptSummary(true);
    const snapshot = resolveLearningProgress(
      makeAll24Lessons(16),
      makePassedPhaseExams(3),
      [],
      Date.now(),
      script
    );

    const parts = buildCurriculumParts(snapshot);
    const part2 = parts[0];
    expect(part2.isFullyPassed).toBe(false);
    expect(part2.hasActiveTarget).toBe(true);
    expect(shouldCollapsePartByDefault(part2)).toBe(false);

    // Phases 1..3 inside Part 2 should collapse, but phase 4 (with active phase exam) stays open
    expect(
      shouldCollapsePhaseByDefault(
        part2.phases[0],
        snapshot.activeLessonId,
        snapshot.activePhaseExamKey
      )
    ).toBe(true);
    expect(
      shouldCollapsePhaseByDefault(
        part2.phases[3],
        snapshot.activeLessonId,
        snapshot.activePhaseExamKey
      )
    ).toBe(false);
  });

  it("collapses completed phases inside an active part while keeping the active phase expanded", () => {
    const script = makeScriptSummary(true);
    const snapshot = resolveLearningProgress(
      makeAll24Lessons(9),
      makePassedPhaseExams(2),
      [],
      Date.now(),
      script
    );

    const parts = buildCurriculumParts(snapshot);
    const part2 = parts[0];
    expect(shouldCollapsePartByDefault(part2)).toBe(false);

    // Phase 1 and Phase 2 are passed -> collapsed
    expect(
      shouldCollapsePhaseByDefault(
        part2.phases[0],
        snapshot.activeLessonId,
        snapshot.activePhaseExamKey
      )
    ).toBe(true);
    expect(
      shouldCollapsePhaseByDefault(
        part2.phases[1],
        snapshot.activeLessonId,
        snapshot.activePhaseExamKey
      )
    ).toBe(true);
    // Phase 3 contains active chapter 10 -> expanded
    expect(
      shouldCollapsePhaseByDefault(
        part2.phases[2],
        snapshot.activeLessonId,
        snapshot.activePhaseExamKey
      )
    ).toBe(false);
  });

  it("builds concise non-redundant Dutch header subtitles without forbidden punctuation", () => {
    // Stage 1: Script gate active
    const scriptIncomplete = makeScriptSummary(false);
    const snap1 = resolveLearningProgress(
      makeAll24Lessons(0),
      {},
      [],
      Date.now(),
      scriptIncomplete
    );
    const sub1 = buildLearnPathHeaderSubtitle(snap1, scriptIncomplete);
    expect(sub1).toContain("Deel 1:");
    expect(sub1).not.toMatch(FORBIDDEN_UI_CHARS);

    // Stage 2: Part 1 passed, in Part 2
    const scriptPassed = makeScriptSummary(true);
    const snap2 = resolveLearningProgress(
      makeAll24Lessons(4),
      makePassedPhaseExams(1),
      [],
      Date.now(),
      scriptPassed
    );
    const sub2 = buildLearnPathHeaderSubtitle(snap2, scriptPassed);
    expect(sub2).toBe("4 van 24 hoofdstukken behaald");
    expect(sub2).not.toMatch(FORBIDDEN_UI_CHARS);

    // Stage 3: Part 1 and Part 2 passed, in Part 3
    const snap3 = resolveLearningProgress(
      makeAll24Lessons(16),
      makePassedPhaseExams(4),
      [],
      Date.now(),
      scriptPassed
    );
    const sub3 = buildLearnPathHeaderSubtitle(snap3, scriptPassed);
    expect(sub3).toBe("16 van 24 hoofdstukken behaald");
    expect(sub3).not.toMatch(FORBIDDEN_UI_CHARS);
  });

  it("resolves jump target labels for active chapters, phase exams, and completed courses", () => {
    const scriptPassed = makeScriptSummary(true);

    // Active chapter 17
    const snapChapter = resolveLearningProgress(
      makeAll24Lessons(16),
      makePassedPhaseExams(4),
      [],
      Date.now(),
      scriptPassed
    );
    const jumpChapter = getActiveJumpTarget(snapChapter, scriptPassed);
    expect(jumpChapter).toEqual({
      targetKey: "lesson_17",
      labelNl: "Naar H17: Reis Tur Abdin",
    });

    // Active phase exam 5 (phase id 4 -> display 5)
    const snapPhaseExam = resolveLearningProgress(
      makeAll24Lessons(16),
      makePassedPhaseExams(3),
      [],
      Date.now(),
      scriptPassed
    );
    const jumpPhaseExam = getActiveJumpTarget(snapPhaseExam, scriptPassed);
    expect(jumpPhaseExam).toEqual({
      targetKey: "phase_4",
      labelNl: "Naar Fasetoets 5: Gesprekken",
    });

    // Completed course -> null
    const snapDone = resolveLearningProgress(
      makeAll24Lessons(24),
      makePassedPhaseExams(6),
      [],
      Date.now(),
      scriptPassed
    );
    expect(getActiveJumpTarget(snapDone, scriptPassed)).toBeNull();
  });
});
