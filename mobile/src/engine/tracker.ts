import { eq, sql } from "drizzle-orm";
import { getDb, getRawSqlite } from "../db/client";
import { dailyActivity, SkillPillar, srsCards, srsReviewLogs } from "../db/schema";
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
 * Leest alle permanente XP- en streak-statistieken rechtstreeks uit SQLite (Single Source of Truth)
 * en synchroniseert deze atomair met Zustand. Reset todayXp automatisch op een nieuwe dag.
 */
export function syncUserStatsFromDb(): SyncedUserStats {
  const rawDb = getRawSqlite();
  const todayIso = getTodayIsoDate();

  const totalRow = rawDb.getFirstSync<{ total_xp: number | null }>(
    `SELECT COALESCE(SUM(xp_earned), 0) AS total_xp FROM daily_activity`
  );
  const todayRow = rawDb.getFirstSync<{ today_xp: number | null }>(
    `SELECT COALESCE(xp_earned, 0) AS today_xp FROM daily_activity WHERE date_iso = ?`,
    [todayIso]
  );
  const activeDates = rawDb
    .getAllSync<{ date_iso: string }>(
      `SELECT date_iso FROM daily_activity WHERE xp_earned > 0 OR reviews_completed > 0 OR lessons_completed > 0 ORDER BY date_iso ASC`
    )
    .map((r) => r.date_iso);

  // Bereken longestStreak en currentStreak exact uit aaneengesloten kalenderdagen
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
    totalXp: totalRow?.total_xp ?? 0,
    todayXp: todayRow?.today_xp ?? 0,
    currentStreak,
    longestStreak,
    lastActiveDateIso:
      activeDates.length > 0 ? activeDates[activeDates.length - 1] : null,
  };

  useAppStore.getState().hydrateStatsFromDb(stats);
  return stats;
}

/**
 * Haalt alle unieke vaardigheidskanalen op waarop dit woord minstens 1x correct is beantwoord.
 */
export function getPassedPillarsForItem(itemId: string): SkillPillar[] {
  const rawDb = getRawSqlite();
  const rows = rawDb.getAllSync<{ skill_pillar: SkillPillar }>(
    `SELECT DISTINCT skill_pillar FROM srs_review_logs WHERE item_id = ? AND is_correct = 1`,
    [itemId]
  );
  return rows.map((r) => r.skill_pillar);
}

/**
 * Controleert of nieuwe XP een levelgrens heeft overschreden en plaatst het event in de queue.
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
  skillPillar: SkillPillar;
  isCorrect: boolean;
  responseTimeMs: number;
  explicitRating?: ReviewRating;
  studyDurationSeconds?: number;
  isRetry?: boolean;
  immediateLevelUpModal?: boolean;
}

/**
 * Verwerkt een beantwoorde vraag met anti-farming XP-economie & Multi-Channel Mastery Gate.
 */
export async function recordExerciseAttempt(params: RecordExerciseParams) {
  const db = getDb();
  const nowMs = Date.now();
  const todayIso = getTodayIsoDate();
  const oldTotalXp = useAppStore.getState().totalXp;

  const rating =
    params.explicitRating ??
    deriveRatingFromPerformance(params.isCorrect, params.responseTimeMs);

  const existingCards = await db
    .select()
    .from(srsCards)
    .where(eq(srsCards.itemId, params.itemId))
    .limit(1);

  const currentCard = existingCards[0] ?? {
    itemId: params.itemId,
    itemType: "word" as const,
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

  // Multi-Channel Mastery Gate: pas 'mastered' na >= 3 unieke behaalde kanalen
  if (nextState.status === "mastered") {
    const passedPillars = new Set<SkillPillar>(getPassedPillarsForItem(params.itemId));
    if (params.isCorrect) {
      passedPillars.add(params.skillPillar);
    }
    if (passedPillars.size < 3) {
      nextState.status = "review";
    }
  }

  // Gebalanceerde anti-farming XP-economie:
  // 0 XP bij fout of retry; +8 XP voor hogere modaliteiten; +5 XP voor basis-herkenning
  const xpEarned =
    !params.isCorrect || params.isRetry
      ? 0
      : params.skillPillar === "vocabulary"
      ? 5
      : 8;

  const addedSeconds =
    params.studyDurationSeconds ??
    Math.max(2, Math.round(params.responseTimeMs / 1000));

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
  checkAndQueueLevelUp(
    oldTotalXp,
    synced.totalXp,
    Boolean(params.immediateLevelUpModal)
  );

  return {
    nextState,
    xpEarned,
    rating,
  };
}

/**
 * Slaat XP van een voltooide dialoogvraag netjes op in SQLite daily_activity (dicht het XP-lek).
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
 * Slaat een afgeronde spreek-stap (A/B Shadowing) op in SQLite (+5 XP, eenmalig per stap).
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
 * Markeert een afgeronde lesronde en kent een gebalanceerde bonus (+15 XP) toe.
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
