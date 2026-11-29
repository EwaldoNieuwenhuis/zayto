import { and, desc, eq, gt, inArray, lte, ne } from "drizzle-orm";
import {
  dailyActivity,
  SkillPillar,
  srsCards,
  srsReviewLogs,
  WordRow,
  words,
} from "../../../db/schema";
import { BaseRepository } from "./BaseRepository";

export interface DueReviewCard {
  word: WordRow;
  status: string;
  easinessFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  avgResponseMs: number;
  passedPillars: SkillPillar[];
}

export interface VocabularyBreakdown {
  total: number;
  newCount: number;
  learningCount: number;
  reviewCount: number;
  masteredCount: number;
  dueNowCount: number;
  avgFluencyMs: number;
}

export interface StruggleWordItem {
  id: string;
  suraytLat: string;
  suraytSerto: string;
  translationNl: string;
  rootRadicals: string | null;
  audioUrl: string | null;
  lapses: number;
  errorRatePercent: number;
  avgResponseMs: number;
}

export interface HeatmapDayCell {
  dateIso: string;
  studySeconds: number;
  reviewsCompleted: number;
  xpEarned: number;
  intensity: 0 | 1 | 2 | 3 | 4;
}

const REVIEW_STATUS_ORDER: Record<string, number> = {
  learning: 1,
  review: 2,
  new: 3,
  mastered: 4,
};

export function isCardDueForReview(status: string, nextReviewAt: number, nowMs: number): boolean {
  return status !== "new" && nextReviewAt <= nowMs;
}

export class AnalyticsRepository extends BaseRepository {
  private hydrateDueCards(
    slice: { word: WordRow; card: typeof srsCards.$inferSelect }[]
  ): DueReviewCard[] {
    if (!slice.length) return [];

    const itemIds = slice.map((s) => s.word.id);
    const passedLogs = this.db
      .select({
        itemId: srsReviewLogs.itemId,
        skillPillar: srsReviewLogs.skillPillar,
      })
      .from(srsReviewLogs)
      .where(and(inArray(srsReviewLogs.itemId, itemIds), eq(srsReviewLogs.isCorrect, 1)))
      .all();

    const pillarsByItem = new Map<string, Set<SkillPillar>>();
    for (const log of passedLogs) {
      const set = pillarsByItem.get(log.itemId) ?? new Set<SkillPillar>();
      set.add(log.skillPillar);
      pillarsByItem.set(log.itemId, set);
    }

    return slice.map(({ word, card }) => ({
      word,
      status: card.status,
      easinessFactor: card.easinessFactor,
      intervalDays: card.intervalDays,
      repetitions: card.repetitions,
      lapses: card.lapses,
      avgResponseMs: card.avgResponseMs,
      passedPillars: Array.from(pillarsByItem.get(word.id) ?? []),
    }));
  }

  getDueReviewQueue(limit = 10, nowMs = Date.now()): DueReviewCard[] {
    const joined = this.db
      .select({
        word: words,
        card: srsCards,
      })
      .from(srsCards)
      .innerJoin(words, eq(words.id, srsCards.itemId))
      .where(and(ne(srsCards.status, "new"), lte(srsCards.nextReviewAt, nowMs)))
      .all();

    joined.sort((a, b) => {
      const sA = REVIEW_STATUS_ORDER[a.card.status] ?? 4;
      const sB = REVIEW_STATUS_ORDER[b.card.status] ?? 4;
      if (sA !== sB) return sA - sB;
      const lapseDiff = b.card.lapses - a.card.lapses;
      if (lapseDiff !== 0) return lapseDiff;
      return a.card.nextReviewAt - b.card.nextReviewAt;
    });

    return this.hydrateDueCards(joined.slice(0, limit));
  }

  getLearnedPracticeQueue(limit = 10): DueReviewCard[] {
    const joined = this.db
      .select({
        word: words,
        card: srsCards,
      })
      .from(srsCards)
      .innerJoin(words, eq(words.id, srsCards.itemId))
      .where(ne(srsCards.status, "new"))
      .all();

    joined.sort((a, b) => {
      const lapseDiff = b.card.lapses - a.card.lapses;
      if (lapseDiff !== 0) return lapseDiff;
      const reviewedA = a.card.lastReviewedAt ?? 0;
      const reviewedB = b.card.lastReviewedAt ?? 0;
      if (reviewedA !== reviewedB) return reviewedA - reviewedB;
      return a.card.nextReviewAt - b.card.nextReviewAt;
    });

    return this.hydrateDueCards(joined.slice(0, limit));
  }

  getStruggleReviewCards(limit = 10): DueReviewCard[] {
    const rows = this.db
      .select({
        word: words,
        card: srsCards,
      })
      .from(srsCards)
      .innerJoin(words, eq(words.id, srsCards.itemId))
      .where(and(ne(srsCards.status, "new"), gt(srsCards.totalReviews, 0)))
      .all()
      .filter(({ card }) => card.lapses > 0 || card.totalCorrect < card.totalReviews);

    rows.sort((a, b) => {
      if (b.card.lapses !== a.card.lapses) return b.card.lapses - a.card.lapses;
      const errA = (a.card.totalReviews - a.card.totalCorrect) / a.card.totalReviews;
      const errB = (b.card.totalReviews - b.card.totalCorrect) / b.card.totalReviews;
      if (errB !== errA) return errB - errA;
      return b.card.avgResponseMs - a.card.avgResponseMs;
    });

    return this.hydrateDueCards(rows.slice(0, limit));
  }

  getVocabularyBreakdown(nowMs = Date.now()): VocabularyBreakdown {
    const cards = this.db.select().from(srsCards).all();
    let newCount = 0;
    let learningCount = 0;
    let reviewCount = 0;
    let masteredCount = 0;
    let dueNowCount = 0;
    let msSum = 0;
    let msCount = 0;

    for (const c of cards) {
      if (c.status === "new") newCount += 1;
      else if (c.status === "learning") learningCount += 1;
      else if (c.status === "review") reviewCount += 1;
      else if (c.status === "mastered") masteredCount += 1;

      if (isCardDueForReview(c.status, c.nextReviewAt, nowMs)) {
        dueNowCount += 1;
      }
      if (c.avgResponseMs > 0) {
        msSum += c.avgResponseMs;
        msCount += 1;
      }
    }

    return {
      total: cards.length,
      newCount,
      learningCount,
      reviewCount,
      masteredCount,
      dueNowCount,
      avgFluencyMs: msCount > 0 ? Math.round(msSum / msCount) : 0,
    };
  }

  getStruggleWords(limit = 10): StruggleWordItem[] {
    const rows = this.db
      .select({
        word: words,
        card: srsCards,
      })
      .from(srsCards)
      .innerJoin(words, eq(words.id, srsCards.itemId))
      .where(gt(srsCards.totalReviews, 0))
      .all()
      .filter(({ card }) => card.lapses > 0 || card.totalCorrect < card.totalReviews);

    rows.sort((a, b) => {
      if (b.card.lapses !== a.card.lapses) return b.card.lapses - a.card.lapses;
      const errA = (a.card.totalReviews - a.card.totalCorrect) / a.card.totalReviews;
      const errB = (b.card.totalReviews - b.card.totalCorrect) / b.card.totalReviews;
      if (errB !== errA) return errB - errA;
      return b.card.avgResponseMs - a.card.avgResponseMs;
    });

    return rows.slice(0, limit).map(({ word, card }) => ({
      id: word.id,
      suraytLat: word.suraytLat,
      suraytSerto: word.suraytSerto,
      translationNl: word.translationNl,
      rootRadicals: word.rootRadicals,
      audioUrl: word.audioUrl,
      lapses: card.lapses,
      errorRatePercent:
        card.totalReviews > 0
          ? Math.round(((card.totalReviews - card.totalCorrect) / card.totalReviews) * 100)
          : 0,
      avgResponseMs: card.avgResponseMs,
    }));
  }

  getYearlyActivityHeatmap(daysCount = 140): HeatmapDayCell[] {
    const existingRows = this.db
      .select()
      .from(dailyActivity)
      .orderBy(desc(dailyActivity.dateIso))
      .limit(366)
      .all();

    const activityMap = new Map(existingRows.map((r) => [r.dateIso, r]));
    const result: HeatmapDayCell[] = [];
    const today = new Date();

    for (let i = daysCount - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const entry = activityMap.get(iso);

      const reviews = entry?.reviewsCompleted ?? 0;
      const xp = entry?.xpEarned ?? 0;
      let intensity: 0 | 1 | 2 | 3 | 4 = 0;

      if (reviews >= 35 || xp >= 300) intensity = 4;
      else if (reviews >= 20 || xp >= 150) intensity = 3;
      else if (reviews >= 8 || xp >= 60) intensity = 2;
      else if (reviews >= 1 || xp > 0) intensity = 1;

      result.push({
        dateIso: iso,
        studySeconds: entry?.studySeconds ?? 0,
        reviewsCompleted: reviews,
        xpEarned: xp,
        intensity,
      });
    }

    return result;
  }
}
