import { createTestDrizzleDb } from "../../setup/createTestDrizzleDb";
import {
  AnalyticsRepository,
  ExamRepository,
  LessonRepository,
  WordRepository,
} from "../../../src/core/db/repositories";
import { lessons, srsCards, srsReviewLogs, words } from "../../../src/db/schema";
import { SAMPLE_WORDS } from "../../fixtures/words.fixture";

describe("Drizzle ORM OOP Repositories (in-memory sql.js)", () => {
  test("ExamRepository persists and resumes sessions and tracks bestScore and remediation", async () => {
    const { db } = await createTestDrizzleDb();
    const repo = new ExamRepository(db as any);

    repo.saveActiveSession({
      examKey: "chapter_lesson_01",
      examType: "chapter",
      questionsJson: "[]",
      answersJson: "[]",
      currentIndex: 3,
      leaveWarnings: 1,
      startedAt: 1_700_000_000_000,
      timeLimitSec: 240,
      status: "in_progress",
    });

    const resumed = repo.getActiveSession("chapter_lesson_01");
    expect(resumed?.currentIndex).toBe(3);
    expect(resumed?.leaveWarnings).toBe(1);

    // 1st attempt failed -> needsRemediation = true, active session cleared
    const failOutcome = repo.recordOutcome({
      examKey: "chapter_lesson_01",
      examType: "chapter",
      passed: false,
      scorePct: 65,
      missedWordIds: ["w_slomo", "w_mes"],
    });
    expect(failOutcome.passed).toBe(false);
    expect(failOutcome.needsRemediation).toBe(true);
    expect(failOutcome.remediationWordIds).toEqual(["w_slomo", "w_mes"]);
    expect(repo.getActiveSession("chapter_lesson_01")).toBeNull();

    // Completing remediation unlocks the exam
    repo.clearRemediation("chapter_lesson_01");
    expect(repo.getResult("chapter_lesson_01")?.needsRemediation).toBe(false);

    // 2nd attempt passed -> passed = true, bestScore = 92
    const passOutcome = repo.recordOutcome({
      examKey: "chapter_lesson_01",
      examType: "chapter",
      passed: true,
      scorePct: 92,
      missedWordIds: [],
    });
    expect(passOutcome.passed).toBe(true);
    expect(passOutcome.bestScore).toBe(92);
    expect(passOutcome.attempts).toBe(2);

    // 3rd attempt (voluntary retake of already-passed exam) failed -> passed stays true, no remediation lock
    const voluntaryRetakeFail = repo.recordOutcome({
      examKey: "chapter_lesson_01",
      examType: "chapter",
      passed: false,
      scorePct: 70,
      missedWordIds: ["w_slomo"],
    });
    expect(voluntaryRetakeFail.passed).toBe(true);
    expect(voluntaryRetakeFail.bestScore).toBe(92);
    expect(voluntaryRetakeFail.needsRemediation).toBe(false);
    expect(voluntaryRetakeFail.remediationWordIds).toEqual([]);
  });

  test("ExamRepository.getActiveSessionSummaries projects lightweight metadata and question counts", async () => {
    const { db } = await createTestDrizzleDb();
    const repo = new ExamRepository(db as any);

    repo.saveActiveSession({
      examKey: "chapter_lesson_02",
      examType: "chapter",
      questionsJson: JSON.stringify([{ id: "q1" }, { id: "q2" }, { id: "q3" }]),
      answersJson: "[]",
      currentIndex: 1,
      leaveWarnings: 0,
      startedAt: 1_700_000_000_000,
      timeLimitSec: 240,
      status: "in_progress",
    });

    const summaries = repo.getActiveSessionSummaries();
    expect(summaries).toHaveLength(1);
    expect(summaries[0]).toMatchObject({
      examKey: "chapter_lesson_02",
      examType: "chapter",
      currentIndex: 1,
      totalQuestions: 3,
      startedAt: 1_700_000_000_000,
      timeLimitSec: 240,
    });
  });

  test("LessonRepository and WordRepository compute honest chapterState via Drizzle ORM", async () => {
    const { db } = await createTestDrizzleDb();
    const lessonRepo = new LessonRepository(db as any);
    const wordRepo = new WordRepository(db as any);
    const examRepo = new ExamRepository(db as any);

    db.insert(lessons)
      .values({
        id: "lesson_01",
        slug: "les-1",
        titleNl: "Les 1: Alfabet",
        titleSuraytLat: "Olafbiṯ",
        titleSuraytSerto: "ܐܳܠܰܦܒܺܝܬ݂",
        locationTheme: "Midyat",
        cefrLevel: "A1",
        orderIndex: 1,
        descriptionNl: "Testles",
      })
      .run();

    for (const w of SAMPLE_WORDS) {
      db.insert(words).values(w).run();
      db.insert(srsCards)
        .values({
          itemId: w.id,
          itemType: "word",
          status: "learning",
          repetitions: 1,
          nextReviewAt: Date.now() + 86400000,
        })
        .run();
    }

    // All 4 words have repetitions >= 1, exam not yet passed -> ready_for_exam
    const beforeExam = lessonRepo.getAllWithProgress();
    expect(beforeExam).toHaveLength(1);
    expect(beforeExam[0].learnedWords).toBe(4);
    expect(beforeExam[0].chapterState).toBe("ready_for_exam");

    // Failed first exam attempt -> needs_remediation
    examRepo.recordOutcome({
      examKey: "chapter_lesson_01",
      examType: "chapter",
      passed: false,
      scorePct: 50,
      missedWordIds: ["w_slomo"],
    });
    expect(lessonRepo.getAllWithProgress()[0].chapterState).toBe("needs_remediation");

    // Clearing remediation unlocks ready_for_exam again
    examRepo.clearRemediation("chapter_lesson_01");
    expect(lessonRepo.getAllWithProgress()[0].chapterState).toBe("ready_for_exam");

    // After passing the chapter exam -> passed
    examRepo.recordOutcome({
      examKey: "chapter_lesson_01",
      examType: "chapter",
      passed: true,
      scorePct: 90,
      missedWordIds: [],
    });
    const afterExam = lessonRepo.getAllWithProgress();
    expect(afterExam[0].chapterState).toBe("passed");
    expect(afterExam[0].bestExamScore).toBe(90);

    // WordRepository dictionary search
    const found = wordRepo.searchDictionary("slomo");
    expect(found.map((w) => w.id)).toContain("w_slomo");
  });

  test("AnalyticsRepository excludes unseen 'new' cards from due queue and hydrates struggle cards", async () => {
    const { db } = await createTestDrizzleDb();
    const analyticsRepo = new AnalyticsRepository(db as any);

    for (const w of SAMPLE_WORDS) {
      db.insert(words).values(w).run();
    }

    const nowMs = 1_700_000_000_000;
    // Card 0: unseen 'new' card with nextReviewAt = 0 -> must NEVER appear in due or learned queues
    db.insert(srsCards)
      .values({
        itemId: SAMPLE_WORDS[0].id,
        itemType: "word",
        status: "new",
        repetitions: 0,
        lapses: 0,
        totalReviews: 0,
        totalCorrect: 0,
        nextReviewAt: 0,
      })
      .run();

    // Card 1: learned card, due now, with lapses and 1 passed pillar
    db.insert(srsCards)
      .values({
        itemId: SAMPLE_WORDS[1].id,
        itemType: "word",
        status: "learning",
        repetitions: 2,
        lapses: 3,
        totalReviews: 5,
        totalCorrect: 2,
        nextReviewAt: nowMs - 1000,
      })
      .run();

    db.insert(srsReviewLogs)
      .values({
        itemId: SAMPLE_WORDS[1].id,
        skillPillar: "vocabulary",
        rating: 3,
        isCorrect: 1,
        responseTimeMs: 1200,
        reviewedAt: nowMs - 5000,
      })
      .run();

    // Card 2: learned card, NOT due yet (future nextReviewAt)
    db.insert(srsCards)
      .values({
        itemId: SAMPLE_WORDS[2].id,
        itemType: "word",
        status: "review",
        repetitions: 4,
        lapses: 0,
        totalReviews: 4,
        totalCorrect: 4,
        nextReviewAt: nowMs + 86_400_000,
      })
      .run();

    const breakdown = analyticsRepo.getVocabularyBreakdown(nowMs);
    const dueQueue = analyticsRepo.getDueReviewQueue(25, nowMs);
    const learnedQueue = analyticsRepo.getLearnedPracticeQueue(25);
    const struggleCards = analyticsRepo.getStruggleReviewCards(10);

    expect(breakdown.dueNowCount).toBe(1);
    expect(dueQueue.map((c) => c.word.id)).toEqual([SAMPLE_WORDS[1].id]);
    expect(learnedQueue.map((c) => c.word.id)).toEqual([SAMPLE_WORDS[1].id, SAMPLE_WORDS[2].id]);
    expect(struggleCards).toHaveLength(1);
    expect(struggleCards[0].word.id).toBe(SAMPLE_WORDS[1].id);
    expect(struggleCards[0].lapses).toBe(3);
    expect(struggleCards[0].passedPillars).toEqual(["vocabulary"]);
  });
});
