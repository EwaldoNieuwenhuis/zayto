import { and, asc, eq, sql } from "drizzle-orm";
import { getDb } from "../db/client";
import { dailyActivity, SkillPillar, srsCards, SrsItemType, srsReviewLogs } from "../db/schema";
import { calculateNextSrsState, deriveRatingFromPerformance, ReviewRating } from "./srs";
import { getLevelProgress } from "./levels";
import { SyncedUserStats, useAppStore } from "../store/useAppStore";

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDaysIso(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/**
 * Reads persistent XP and streak stats directly from SQLite (single source of truth)
 * and hydrates Zustand atomically. Automatically resets todayXp on a new calendar day.
 */
export function syncUserStatsFromDb(): SyncedUserStats {
  const db = getDb();
  const todayIso = getTodayIsoDate();

  const allActivity = db.select().from(dailyActivity).orderBy(asc(dailyActivity.dateIso)).all();

  let totalXp = 0;
  let todayXp = 0;
  const activeDates: string[] = [];

  for (const row of allActivity) {
    totalXp += row.xpEarned;
    if (row.dateIso === todayIso) {
      todayXp = row.xpEarned;
    }
    if (row.xpEarned > 0 || row.reviewsCompleted > 0 || row.lessonsCompleted > 0) {
      activeDates.push(row.dateIso);
    }
  }

  // Compute longestStreak and currentStreak from consecutive calendar dates
  let longestStreak = 0;
  let run = 0;
  for (let i = 0; i < activeDates.length; i++) {
    if (i === 0) {
      run = 1;
    } else {
      const expectedNext = addDaysIso(activeDates[i - 1], 1);
      run = activeDates[i] === expectedNext ? run + 1 : 1;
    }
    if (run > longestStreak) longestStreak = run;
  }

  const activeSet = new Set(activeDates);
  const yesterdayIso = addDaysIso(todayIso, -1);
  let currentStreak = 0;
  let cursor = activeSet.has(todayIso)
    ? todayIso
    : activeSet.has(yesterdayIso)
      ? yesterdayIso
      : null;

  while (cursor && activeSet.has(cursor)) {
    currentStreak += 1;
    cursor = addDaysIso(cursor, -1);
  }

  const stats: SyncedUserStats = {
    totalXp,
    todayXp,
    currentStreak,
    longestStreak,
    lastActiveDateIso: activeDates.length > 0 ? activeDates[activeDates.length - 1] : null,
  };

  useAppStore.getState().hydrateStatsFromDb(stats);
  return stats;
}

/**
 * Returns all unique skill pillars on which this item has been answered correctly at least once.
 */
export function getPassedPillarsForItem(itemId: string): SkillPillar[] {
  const db = getDb();
  const rows = db
    .select({ skillPillar: srsReviewLogs.skillPillar })
    .from(srsReviewLogs)
    .where(and(eq(srsReviewLogs.itemId, itemId), eq(srsReviewLogs.isCorrect, 1)))
    .all();
  return Array.from(new Set(rows.map((r) => r.skillPillar)));
}

/**
 * Checks whether newly earned XP crossed a level threshold and queues a Level-Up event.
 */
function checkAndQueueLevelUp(
  oldTotalXp: number,
  newTotalXp: number,
  showImmediately: boolean
): void {
  const oldProg = getLevelProgress(oldTotalXp);
  const newProg = getLevelProgress(newTotalXp);
  if (newProg.level > oldProg.level) {
    useAppStore.getState().queueLevelUp(
      {
        fromLevel: oldProg.level,
        toLevel: newProg.level,
        tier: newProg.tier,
        totalXp: newTotalXp,
      },
      showImmediately
    );
  }
}

export interface RecordExerciseParams {
  itemId: string;
  itemType?: SrsItemType;
  skillPillar: SkillPillar;
  isCorrect: boolean;
  responseTimeMs: number;
  explicitRating?: ReviewRating;
  studyDurationSeconds?: number;
  isRetry?: boolean;
  immediateLevelUpModal?: boolean;
}

/**
 * Processes an answered question with anti-farming XP economy and Multi-Channel Mastery Gate.
 */
export async function recordExerciseAttempt(params: RecordExerciseParams) {
  const db = getDb();
  const nowMs = Date.now();
  const todayIso = getTodayIsoDate();
  const oldTotalXp = useAppStore.getState().totalXp;

  const rating =
    params.explicitRating ?? deriveRatingFromPerformance(params.isCorrect, params.responseTimeMs);

  const existingCards = await db
    .select()
    .from(srsCards)
    .where(eq(srsCards.itemId, params.itemId))
    .limit(1);

  const resolvedItemType: SrsItemType = existingCards[0]?.itemType ?? params.itemType ?? "word";
  const currentCard = existingCards[0] ?? {
    itemId: params.itemId,
    itemType: resolvedItemType,
    status: "new" as const,
    easinessFactor: 2.5,
    stability: 0.0,
    difficulty: 5.0,
    intervalDays: 0,
    repetitions: 0,
    lapses: 0,
    correctStreak: 0,
    totalReviews: 0,
    totalCorrect: 0,
    avgResponseMs: 0,
    lastReviewedAt: null,
    nextReviewAt: 0,
  };

  const nextState = calculateNextSrsState({
    card: currentCard,
    rating,
    responseTimeMs: params.responseTimeMs,
    nowMs,
  });

  // Multi-Channel Mastery Gate:
  // Words require >= 3 unique passed skill pillars; script letters/vowels require >= 2
  const isScriptItem = resolvedItemType === "letter" || resolvedItemType === "vowel";
  const requiredPillars = isScriptItem ? 2 : 3;
  if (
    isScriptItem &&
    nextState.status === "review" &&
    nextState.intervalDays >= 14 &&
    nextState.correctStreak >= 3
  ) {
    nextState.status = "mastered";
  }
  if (nextState.status === "mastered") {
    const passedPillars = new Set<SkillPillar>(getPassedPillarsForItem(params.itemId));
    if (params.isCorrect) {
      passedPillars.add(params.skillPillar);
    }
    if (passedPillars.size < requiredPillars) {
      nextState.status = "review";
    }
  }

  // Balanced anti-farming XP economy:
  // 0 XP on error or retry; +8 XP for harder modalities; +5 XP for basic recognition
  const xpEarned =
    !params.isCorrect || params.isRetry ? 0 : params.skillPillar === "vocabulary" ? 5 : 8;

  const addedSeconds =
    params.studyDurationSeconds ?? Math.max(2, Math.round(params.responseTimeMs / 1000));

  await db
    .insert(srsCards)
    .values({
      itemId: params.itemId,
      itemType: currentCard.itemType,
      ...nextState,
    })
    .onConflictDoUpdate({
      target: srsCards.itemId,
      set: nextState,
    });

  await db.insert(srsReviewLogs).values({
    itemId: params.itemId,
    skillPillar: params.skillPillar,
    rating,
    isCorrect: params.isCorrect ? 1 : 0,
    responseTimeMs: params.responseTimeMs,
    reviewedAt: nowMs,
  });

  await db
    .insert(dailyActivity)
    .values({
      dateIso: todayIso,
      studySeconds: addedSeconds,
      reviewsCompleted: 1,
      lessonsCompleted: 0,
      xpEarned,
    })
    .onConflictDoUpdate({
      target: dailyActivity.dateIso,
      set: {
        studySeconds: sql`${dailyActivity.studySeconds} + ${addedSeconds}`,
        reviewsCompleted: sql`${dailyActivity.reviewsCompleted} + 1`,
        xpEarned: sql`${dailyActivity.xpEarned} + ${xpEarned}`,
      },
    });

  const synced = syncUserStatsFromDb();
  checkAndQueueLevelUp(oldTotalXp, synced.totalXp, Boolean(params.immediateLevelUpModal));

  return {
    nextState,
    xpEarned,
    rating,
  };
}

/**
 * Persists XP from a completed dialogue listening question to SQLite daily_activity.
 */
export async function recordDialogueAttempt(isCorrect: boolean): Promise<number> {
  const db = getDb();
  const todayIso = getTodayIsoDate();
  const oldTotalXp = useAppStore.getState().totalXp;
  const xpEarned = isCorrect ? 10 : 0;

  await db
    .insert(dailyActivity)
    .values({
      dateIso: todayIso,
      studySeconds: 8,
      reviewsCompleted: 1,
      lessonsCompleted: 0,
      xpEarned,
    })
    .onConflictDoUpdate({
      target: dailyActivity.dateIso,
      set: {
        studySeconds: sql`${dailyActivity.studySeconds} + 8`,
        reviewsCompleted: sql`${dailyActivity.reviewsCompleted} + 1`,
        xpEarned: sql`${dailyActivity.xpEarned} + ${xpEarned}`,
      },
    });

  const synced = syncUserStatsFromDb();
  checkAndQueueLevelUp(oldTotalXp, synced.totalXp, false);
  return xpEarned;
}

/**
 * Persists a completed speaking shadow step (A/B Shadowing) to SQLite (+5 XP per step).
 */
export async function recordSpeakingPractice(): Promise<number> {
  const db = getDb();
  const todayIso = getTodayIsoDate();
  const oldTotalXp = useAppStore.getState().totalXp;
  const xpEarned = 5;

  await db
    .insert(dailyActivity)
    .values({
      dateIso: todayIso,
      studySeconds: 6,
      reviewsCompleted: 1,
      lessonsCompleted: 0,
      xpEarned,
    })
    .onConflictDoUpdate({
      target: dailyActivity.dateIso,
      set: {
        studySeconds: sql`${dailyActivity.studySeconds} + 6`,
        reviewsCompleted: sql`${dailyActivity.reviewsCompleted} + 1`,
        xpEarned: sql`${dailyActivity.xpEarned} + ${xpEarned}`,
      },
    });

  const synced = syncUserStatsFromDb();
  checkAndQueueLevelUp(oldTotalXp, synced.totalXp, false);
  return xpEarned;
}

/**
 * Records a completed lesson round or exam and awards a balanced XP bonus (+15 XP default).
 */
export async function recordLessonCompletion(bonusXp = 15): Promise<void> {
  const db = getDb();
  const todayIso = getTodayIsoDate();
  const oldTotalXp = useAppStore.getState().totalXp;

  await db
    .insert(dailyActivity)
    .values({
      dateIso: todayIso,
      studySeconds: 20,
      reviewsCompleted: 0,
      lessonsCompleted: 1,
      xpEarned: bonusXp,
    })
    .onConflictDoUpdate({
      target: dailyActivity.dateIso,
      set: {
        studySeconds: sql`${dailyActivity.studySeconds} + 20`,
        lessonsCompleted: sql`${dailyActivity.lessonsCompleted} + 1`,
        xpEarned: sql`${dailyActivity.xpEarned} + ${bonusXp}`,
      },
    });

  const synced = syncUserStatsFromDb();
  checkAndQueueLevelUp(oldTotalXp, synced.totalXp, false);
}
