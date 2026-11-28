import { and, asc, eq, gte, inArray, isNotNull, lte, ne } from "drizzle-orm";
import {
  examResults,
  LessonRow,
  lessons,
  SentenceRow,
  sentences,
  srsCards,
  WordRow,
  words,
} from "../../../db/schema";
import { BaseRepository } from "./BaseRepository";

export type ChapterState =
  | "upcoming"
  | "in_progress"
  | "ready_for_exam"
  | "passed";

export interface LessonWithProgress extends LessonRow {
  totalWords: number;
  learnedWords: number;
  masteredWords: number;
  progressPercent: number;
  examPassed: boolean;
  bestExamScore: number | null;
  needsRemediation: boolean;
  chapterState: ChapterState;
}

export interface LessonRoundData {
  lesson: LessonRow;
  batchWords: WordRow[];
  distractorPool: WordRow[];
  dialogueSentences: SentenceRow[];
  roundNumber: number;
  totalRounds: number;
  totalLessonWords: number;
  learnedLessonWords: number;
}

const STATUS_PRIORITY: Record<string, number> = {
  new: 1,
  learning: 2,
  review: 3,
  mastered: 4,
};

export class LessonRepository extends BaseRepository {
  getById(lessonId: string): LessonRow | null {
    return (
      this.db.select().from(lessons).where(eq(lessons.id, lessonId)).get() ??
      null
    );
  }

  getByPhaseRange(minOrder: number, maxOrder: number): LessonRow[] {
    return this.db
      .select()
      .from(lessons)
      .where(and(gte(lessons.orderIndex, minOrder), lte(lessons.orderIndex, maxOrder)))
      .orderBy(asc(lessons.orderIndex))
      .all();
  }

  getLatestLessonIdForPhase(minOrder: number, maxOrder: number): string {
    const phaseLessons = this.getByPhaseRange(minOrder, maxOrder);
    return phaseLessons.length > 0
      ? phaseLessons[phaseLessons.length - 1].id
      : "";
  }

  getAllWithProgress(): LessonWithProgress[] {
    const allLessons = this.db
      .select()
      .from(lessons)
      .orderBy(asc(lessons.orderIndex), asc(lessons.id))
      .all();

    const wordProgressRows = this.db
      .select({
        lessonId: words.lessonId,
        repetitions: srsCards.repetitions,
        status: srsCards.status,
      })
      .from(words)
      .leftJoin(srsCards, eq(srsCards.itemId, words.id))
      .all();

    const allExams = this.db.select().from(examResults).all();
    const examByKey = new Map(allExams.map((e) => [e.examKey, e]));

    const countsByLesson = new Map<
      string,
      { total: number; learned: number; mastered: number }
    >();
    for (const r of wordProgressRows) {
      if (!r.lessonId) continue;
      const cur = countsByLesson.get(r.lessonId) ?? {
        total: 0,
        learned: 0,
        mastered: 0,
      };
      cur.total += 1;
      if ((r.repetitions ?? 0) >= 1) cur.learned += 1;
      if (r.status === "mastered") cur.mastered += 1;
      countsByLesson.set(r.lessonId, cur);
    }

    return allLessons.map((lesson) => {
      const counts = countsByLesson.get(lesson.id) ?? {
        total: 0,
        learned: 0,
        mastered: 0,
      };
      const progressPercent =
        counts.total > 0 ? Math.round((counts.learned / counts.total) * 100) : 0;
      const exam = examByKey.get(`chapter_${lesson.id}`);
      const examPassed = Boolean(exam?.passed);
      const bestExamScore = exam ? exam.bestScore : null;
      const needsRemediation = Boolean(exam?.needsRemediation);

      let chapterState: ChapterState = "upcoming";
      if (examPassed) {
        chapterState = "passed";
      } else if (counts.total > 0 && counts.learned >= counts.total) {
        chapterState = "ready_for_exam";
      } else if (counts.learned > 0) {
        chapterState = "in_progress";
      }

      return {
        ...lesson,
        totalWords: counts.total,
        learnedWords: counts.learned,
        masteredWords: counts.mastered,
        progressPercent,
        examPassed,
        bestExamScore,
        needsRemediation,
        chapterState,
      };
    });
  }

  getWordsOrderedByWeakness(lessonIds: string[]): WordRow[] {
    if (!lessonIds.length) return [];
    const rows = this.db
      .select({
        word: words,
        lapses: srsCards.lapses,
        avgResponseMs: srsCards.avgResponseMs,
        repetitions: srsCards.repetitions,
      })
      .from(words)
      .leftJoin(srsCards, eq(srsCards.itemId, words.id))
      .where(inArray(words.lessonId, lessonIds))
      .all();

    rows.sort((a, b) => {
      const lapseDiff = (b.lapses ?? 0) - (a.lapses ?? 0);
      if (lapseDiff !== 0) return lapseDiff;
      const msDiff = (b.avgResponseMs ?? 0) - (a.avgResponseMs ?? 0);
      if (msDiff !== 0) return msDiff;
      return (a.repetitions ?? 0) - (b.repetitions ?? 0);
    });

    return rows.map((r) => r.word);
  }

  getDialogueSentencesForLessons(lessonIds: string[], limit = 24): SentenceRow[] {
    if (!lessonIds.length) return [];
    const rows = this.db
      .select()
      .from(sentences)
      .where(
        and(inArray(sentences.lessonId, lessonIds), isNotNull(sentences.audioUrl))
      )
      .limit(limit)
      .all();

    return rows.filter((s) => s.translationNl.trim().length > 0);
  }

  getRoundData(lessonId: string, batchSize = 4): LessonRoundData | null {
    const lesson = this.getById(lessonId);
    if (!lesson) return null;

    const joined = this.db
      .select({
        word: words,
        status: srsCards.status,
        lapses: srsCards.lapses,
        repetitions: srsCards.repetitions,
      })
      .from(words)
      .leftJoin(srsCards, eq(srsCards.itemId, words.id))
      .where(eq(words.lessonId, lessonId))
      .all();

    joined.sort((a, b) => {
      const pA = STATUS_PRIORITY[a.status ?? "new"] ?? 4;
      const pB = STATUS_PRIORITY[b.status ?? "new"] ?? 4;
      if (pA !== pB) return pA - pB;
      const lapseDiff = (b.lapses ?? 0) - (a.lapses ?? 0);
      if (lapseDiff !== 0) return lapseDiff;
      const repDiff = (a.repetitions ?? 0) - (b.repetitions ?? 0);
      if (repDiff !== 0) return repDiff;
      return a.word.id.localeCompare(b.word.id);
    });

    const allLessonWords = joined.map((r) => r.word);
    const totalLessonWords = allLessonWords.length;
    const learnedLessonWords = joined.filter(
      (r) => (r.repetitions ?? 0) >= 1
    ).length;

    const batchWords = allLessonWords.slice(0, batchSize);
    let distractorPool = [...allLessonWords];

    if (distractorPool.length < 6) {
      const extraRows = this.db
        .select()
        .from(words)
        .where(
          and(ne(words.lessonId, lessonId), eq(words.cefrLevel, lesson.cefrLevel))
        )
        .limit(12)
        .all();
      distractorPool = [...distractorPool, ...extraRows];
    }

    const totalRounds = Math.max(1, Math.ceil(totalLessonWords / batchSize));
    const roundNumber = Math.min(
      totalRounds,
      Math.floor(learnedLessonWords / batchSize) + 1
    );

    const dialogueSentences = this.getDialogueSentencesForLessons([lessonId], 12);

    return {
      lesson,
      batchWords,
      distractorPool,
      dialogueSentences,
      roundNumber,
      totalRounds,
      totalLessonWords,
      learnedLessonWords,
    };
  }

  getRefreshWords(
    lessonId: string,
    limit = 8
  ): { words: WordRow[]; pool: WordRow[] } {
    const joined = this.db
      .select({
        word: words,
        lapses: srsCards.lapses,
        nextReviewAt: srsCards.nextReviewAt,
        repetitions: srsCards.repetitions,
      })
      .from(words)
      .leftJoin(srsCards, eq(srsCards.itemId, words.id))
      .where(eq(words.lessonId, lessonId))
      .all();

    joined.sort((a, b) => {
      const lapseDiff = (b.lapses ?? 0) - (a.lapses ?? 0);
      if (lapseDiff !== 0) return lapseDiff;
      const nextDiff = (a.nextReviewAt ?? 0) - (b.nextReviewAt ?? 0);
      if (nextDiff !== 0) return nextDiff;
      return (a.repetitions ?? 0) - (b.repetitions ?? 0);
    });

    const all = joined.map((r) => r.word);
    return {
      words: all.slice(0, limit),
      pool: all,
    };
  }
}
