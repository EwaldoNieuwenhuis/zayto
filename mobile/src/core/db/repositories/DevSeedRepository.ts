import { asc, eq } from "drizzle-orm";
import {
  alphabetLetters,
  alphabetVowels,
  appMeta,
  dailyActivity,
  examResults,
  examSessions,
  lessons,
  lessonWords,
  SkillPillar,
  srsCards,
  srsReviewLogs,
  studyMilestones,
  words,
} from "../../../db/schema";
import {
  DevApplyMode,
  DevScriptExamState,
  ResolvedDevExperienceProfile,
} from "../../../dev/devProfileTypes";
import { SCRIPT_LESSONS } from "../../../features/alphabet/engine/scriptCurriculum";
import { SCRIPT_PHASE_EXAM_KEY } from "../../../features/alphabet/engine/scriptExamEngine";
import { BaseRepository } from "./BaseRepository";

const DEV_SEED_FINGERPRINT_KEY = "dev_seed_fingerprint";
const DAY_MS = 24 * 60 * 60 * 1000;
const MASTERED_PILLARS: SkillPillar[] = ["serto_reading", "listening", "vocabulary"];
const SCRIPT_MASTERED_PILLARS: SkillPillar[] = ["serto_reading", "listening"];
const INSERT_CHUNK_SIZE = 40;

export interface DevSeedApplySummary {
  applied: boolean;
  totalXp: number;
  todayXp: number;
  streakDays: number;
  scriptLessonsCompleted: number;
  scriptPhaseSkipped: boolean;
  scriptExamState: DevScriptExamState;
  seededScriptCardsCount: number;
  seededChaptersCount: number;
  passedChaptersCount: number;
  passedPhasesCount: number;
  seededCardsCount: number;
}

function formatIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDaysToDate(baseDate: Date, deltaDays: number): string {
  const copy = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  copy.setDate(copy.getDate() + deltaDays);
  return formatIsoDate(copy);
}

/**
 * Drizzle ORM repository for developer-only experience seeding on startup.
 * Mutates only user-progress tables and never touches static curriculum content.
 */
export class DevSeedRepository extends BaseRepository {
  public getStoredFingerprint(): string | null {
    const row = this.db
      .select({ value: appMeta.value })
      .from(appMeta)
      .where(eq(appMeta.key, DEV_SEED_FINGERPRINT_KEY))
      .get();
    return row?.value ?? null;
  }

  public shouldApplyProfile(fingerprint: string, applyMode: DevApplyMode): boolean {
    if (applyMode === "always") return true;
    return this.getStoredFingerprint() !== fingerprint;
  }

  public applyProfile(
    profile: ResolvedDevExperienceProfile,
    fingerprint: string,
    nowDate: Date = new Date()
  ): DevSeedApplySummary {
    const nowMs = nowDate.getTime();

    // 1. Clear user-progress tables only (static curriculum tables remain untouched)
    this.db.delete(srsReviewLogs).run();
    this.db.delete(srsCards).run();
    this.db.delete(dailyActivity).run();
    this.db.delete(examSessions).run();
    this.db.delete(examResults).run();
    this.db.delete(studyMilestones).run();

    // 2. Seed script phase milestones (alphabet lessons 1..5 / skipped)
    if (profile.scriptPhase.skipped) {
      this.db
        .insert(studyMilestones)
        .values({
          key: "script_phase_skipped",
          status: "completed",
          bestScore: 100,
          completedAt: nowMs,
        })
        .run();
    }
    for (const scriptLessonId of profile.scriptPhase.completedIds) {
      this.db
        .insert(studyMilestones)
        .values({
          key: `script_lesson_${scriptLessonId}`,
          status: "completed",
          bestScore: 100,
          completedAt: nowMs,
        })
        .run();
    }

    const cardRows: (typeof srsCards.$inferInsert)[] = [];
    const logRows: (typeof srsReviewLogs.$inferInsert)[] = [];
    const examRows: (typeof examResults.$inferInsert)[] = [];

    // 2b. Seed alphabet letter/vowel SRS cards and Fasetoets 1 (phase_script) exam result
    const seededScriptCardsCount = this.appendScriptSrsAndExamRows(
      profile,
      nowMs,
      cardRows,
      logRows,
      examRows
    );

    // 3. Seed chapter word SRS cards, review logs, and chapter exam results
    const allLessons = this.db
      .select({ id: lessons.id, orderIndex: lessons.orderIndex })
      .from(lessons)
      .orderBy(asc(lessons.orderIndex), asc(lessons.id))
      .all();

    const junctionWords = this.db
      .select({ id: lessonWords.wordId, lessonId: lessonWords.lessonId })
      .from(lessonWords)
      .orderBy(asc(lessonWords.wordId))
      .all();

    const allWords =
      junctionWords.length > 0
        ? junctionWords
        : this.db
            .select({ id: words.id, lessonId: words.lessonId })
            .from(words)
            .orderBy(asc(words.id))
            .all();

    const wordsByLesson = new Map<string, string[]>();
    for (const w of allWords) {
      if (!w.lessonId) continue;
      const list = wordsByLesson.get(w.lessonId) ?? [];
      list.push(w.id);
      wordsByLesson.set(w.lessonId, list);
    }

    let seededChaptersCount = 0;
    let passedChaptersCount = 0;

    for (const lesson of allLessons) {
      const targetState = profile.chapters[lesson.orderIndex];
      if (!targetState || targetState === "upcoming") continue;

      const lessonWordIds = wordsByLesson.get(lesson.id) ?? [];
      if (lessonWordIds.length === 0) continue;

      seededChaptersCount += 1;

      if (targetState === "in_progress") {
        const learnedCount =
          lessonWordIds.length === 1
            ? 1
            : Math.max(1, Math.min(lessonWordIds.length - 1, Math.floor(lessonWordIds.length / 2)));
        for (const wordId of lessonWordIds.slice(0, learnedCount)) {
          cardRows.push({
            itemId: wordId,
            itemType: "word",
            status: "learning",
            easinessFactor: 2.5,
            stability: 1.5,
            difficulty: 5.0,
            intervalDays: 1,
            repetitions: 1,
            lapses: 0,
            correctStreak: 1,
            totalReviews: 1,
            totalCorrect: 1,
            avgResponseMs: 2400,
            lastReviewedAt: nowMs - DAY_MS,
            nextReviewAt: nowMs + DAY_MS,
          });
          logRows.push({
            itemId: wordId,
            skillPillar: "vocabulary",
            rating: 3,
            isCorrect: 1,
            responseTimeMs: 2400,
            reviewedAt: nowMs - DAY_MS,
          });
        }
      } else if (targetState === "ready_for_exam" || targetState === "needs_remediation") {
        for (const wordId of lessonWordIds) {
          cardRows.push({
            itemId: wordId,
            itemType: "word",
            status: "review",
            easinessFactor: 2.5,
            stability: 6.0,
            difficulty: 4.5,
            intervalDays: 6,
            repetitions: 2,
            lapses: 0,
            correctStreak: 2,
            totalReviews: 2,
            totalCorrect: 2,
            avgResponseMs: 2200,
            lastReviewedAt: nowMs - DAY_MS,
            nextReviewAt: nowMs + 6 * DAY_MS,
          });
          logRows.push({
            itemId: wordId,
            skillPillar: "vocabulary",
            rating: 3,
            isCorrect: 1,
            responseTimeMs: 2200,
            reviewedAt: nowMs - DAY_MS,
          });
        }
        if (targetState === "needs_remediation") {
          examRows.push({
            examKey: `chapter_${lesson.id}`,
            examType: "chapter",
            passed: 0,
            bestScore: 65,
            attempts: 1,
            needsRemediation: 1,
            remediationWordIdsJson: JSON.stringify(lessonWordIds.slice(0, 5)),
            passedAt: null,
          });
        }
      } else if (targetState === "passed") {
        passedChaptersCount += 1;
        for (const wordId of lessonWordIds) {
          cardRows.push({
            itemId: wordId,
            itemType: "word",
            status: "review",
            easinessFactor: 2.6,
            stability: 10.0,
            difficulty: 4.0,
            intervalDays: 10,
            repetitions: 3,
            lapses: 0,
            correctStreak: 3,
            totalReviews: 3,
            totalCorrect: 3,
            avgResponseMs: 1900,
            lastReviewedAt: nowMs - 2 * DAY_MS,
            nextReviewAt: nowMs + 8 * DAY_MS,
          });
          logRows.push({
            itemId: wordId,
            skillPillar: "vocabulary",
            rating: 3,
            isCorrect: 1,
            responseTimeMs: 1900,
            reviewedAt: nowMs - 2 * DAY_MS,
          });
        }
        examRows.push({
          examKey: `chapter_${lesson.id}`,
          examType: "chapter",
          passed: 1,
          bestScore: 92,
          attempts: 1,
          needsRemediation: 0,
          remediationWordIdsJson: "[]",
          passedAt: nowMs - DAY_MS,
        });
      } else if (targetState === "mastered") {
        passedChaptersCount += 1;
        for (const wordId of lessonWordIds) {
          cardRows.push({
            itemId: wordId,
            itemType: "word",
            status: "mastered",
            easinessFactor: 2.7,
            stability: 28.0,
            difficulty: 3.0,
            intervalDays: 28,
            repetitions: 5,
            lapses: 0,
            correctStreak: 5,
            totalReviews: 5,
            totalCorrect: 5,
            avgResponseMs: 1500,
            lastReviewedAt: nowMs - 3 * DAY_MS,
            nextReviewAt: nowMs + 25 * DAY_MS,
          });
          // Satisfy Multi-Channel Mastery Gate (>= 3 passed SkillPillar channels)
          for (const pillar of MASTERED_PILLARS) {
            logRows.push({
              itemId: wordId,
              skillPillar: pillar,
              rating: 4,
              isCorrect: 1,
              responseTimeMs: 1500,
              reviewedAt: nowMs - 3 * DAY_MS,
            });
          }
        }
        examRows.push({
          examKey: `chapter_${lesson.id}`,
          examType: "chapter",
          passed: 1,
          bestScore: 96,
          attempts: 1,
          needsRemediation: 0,
          remediationWordIdsJson: "[]",
          passedAt: nowMs - 2 * DAY_MS,
        });
      }
    }

    // 4. Seed phase exam results
    for (const phaseId of profile.passedPhaseExams) {
      examRows.push({
        examKey: `phase_${phaseId}`,
        examType: "phase",
        passed: 1,
        bestScore: 90,
        attempts: 1,
        needsRemediation: 0,
        remediationWordIdsJson: "[]",
        passedAt: nowMs - DAY_MS,
      });
    }

    // Deduplicate canonical words shared across multiple seeded lessons (keep strongest progress)
    const dedupedCardsById = new Map<string, typeof srsCards.$inferInsert>();
    for (const card of cardRows) {
      const existing = dedupedCardsById.get(card.itemId);
      if (!existing || (card.repetitions ?? 0) > (existing.repetitions ?? 0)) {
        dedupedCardsById.set(card.itemId, card);
      }
    }
    const uniqueCardRows = Array.from(dedupedCardsById.values());

    for (let i = 0; i < uniqueCardRows.length; i += INSERT_CHUNK_SIZE) {
      this.db
        .insert(srsCards)
        .values(uniqueCardRows.slice(i, i + INSERT_CHUNK_SIZE))
        .run();
    }
    for (let i = 0; i < logRows.length; i += INSERT_CHUNK_SIZE) {
      this.db
        .insert(srsReviewLogs)
        .values(logRows.slice(i, i + INSERT_CHUNK_SIZE))
        .run();
    }
    for (let i = 0; i < examRows.length; i += INSERT_CHUNK_SIZE) {
      this.db
        .insert(examResults)
        .values(examRows.slice(i, i + INSERT_CHUNK_SIZE))
        .run();
    }

    // 5. Seed daily_activity for exact totalXp, todayXp, and streakDays
    const activityRows = this.buildDailyActivityRows(profile, nowDate);
    for (let i = 0; i < activityRows.length; i += INSERT_CHUNK_SIZE) {
      this.db
        .insert(dailyActivity)
        .values(activityRows.slice(i, i + INSERT_CHUNK_SIZE))
        .run();
    }

    // 6. Persist fingerprint in app_meta
    this.db
      .insert(appMeta)
      .values({ key: DEV_SEED_FINGERPRINT_KEY, value: fingerprint })
      .onConflictDoUpdate({
        target: appMeta.key,
        set: { value: fingerprint },
      })
      .run();

    return {
      applied: true,
      totalXp: profile.totalXp,
      todayXp: profile.todayXp,
      streakDays: profile.streakDays,
      scriptLessonsCompleted: profile.scriptPhase.completedIds.length,
      scriptPhaseSkipped: profile.scriptPhase.skipped,
      scriptExamState: profile.scriptPhase.examState,
      seededScriptCardsCount,
      seededChaptersCount,
      passedChaptersCount,
      passedPhasesCount: profile.passedPhaseExams.length,
      seededCardsCount: cardRows.length,
    };
  }

  private appendScriptSrsAndExamRows(
    profile: ResolvedDevExperienceProfile,
    nowMs: number,
    cardRows: (typeof srsCards.$inferInsert)[],
    logRows: (typeof srsReviewLogs.$inferInsert)[],
    examRows: (typeof examResults.$inferInsert)[]
  ): number {
    const { completedIds, skipped, examState, mastery } = profile.scriptPhase;
    const shouldSeedAllScriptItems = skipped || examState === "passed";
    const completedSet = new Set(completedIds);

    const targetLetterOrders = new Set<number>();
    let includeVowels = shouldSeedAllScriptItems || completedSet.has("script_05_vowels_zowe");
    if (!shouldSeedAllScriptItems) {
      for (const def of SCRIPT_LESSONS) {
        if (!completedSet.has(def.id)) continue;
        for (const order of def.targetOrderSyriac) {
          targetLetterOrders.add(order);
        }
        if (def.mode === "vowels") {
          includeVowels = true;
        }
      }
    }

    const allLetters = this.db
      .select({ id: alphabetLetters.id, orderSyriac: alphabetLetters.orderSyriac })
      .from(alphabetLetters)
      .orderBy(asc(alphabetLetters.orderSyriac))
      .all();

    const allSuraytVowels = this.db
      .select({
        id: alphabetVowels.id,
        symbolSerto: alphabetVowels.symbolSerto,
        latinValue: alphabetVowels.latinValue,
      })
      .from(alphabetVowels)
      .where(eq(alphabetVowels.system, "surayt"))
      .orderBy(asc(alphabetVowels.orderIndex))
      .all()
      .filter((v) => Boolean(v.symbolSerto && v.latinValue));

    const scriptTargets: { id: string; itemType: "letter" | "vowel" }[] = [];
    for (const letter of allLetters) {
      if (shouldSeedAllScriptItems || targetLetterOrders.has(letter.orderSyriac)) {
        scriptTargets.push({ id: letter.id, itemType: "letter" });
      }
    }
    if (includeVowels) {
      for (const vowel of allSuraytVowels) {
        scriptTargets.push({ id: vowel.id, itemType: "vowel" });
      }
    }

    let seededScriptCardsCount = 0;
    if (mastery !== "none" && scriptTargets.length > 0) {
      scriptTargets.forEach((target, idx) => {
        seededScriptCardsCount += 1;
        const isWeakRemediationItem = examState === "needs_remediation" && idx < 5;

        if (isWeakRemediationItem) {
          cardRows.push({
            itemId: target.id,
            itemType: target.itemType,
            status: "learning",
            easinessFactor: 2.1,
            stability: 1.0,
            difficulty: 6.5,
            intervalDays: 1,
            repetitions: 1,
            lapses: 2,
            correctStreak: 0,
            totalReviews: 4,
            totalCorrect: 2,
            avgResponseMs: 3100,
            lastReviewedAt: nowMs - DAY_MS,
            nextReviewAt: nowMs - DAY_MS,
          });
          logRows.push(
            {
              itemId: target.id,
              skillPillar: "serto_reading",
              rating: 3,
              isCorrect: 1,
              responseTimeMs: 2600,
              reviewedAt: nowMs - 2 * DAY_MS,
            },
            {
              itemId: target.id,
              skillPillar: "serto_reading",
              rating: 1,
              isCorrect: 0,
              responseTimeMs: 3500,
              reviewedAt: nowMs - DAY_MS,
            }
          );
        } else if (mastery === "mastered") {
          cardRows.push({
            itemId: target.id,
            itemType: target.itemType,
            status: "mastered",
            easinessFactor: 2.7,
            stability: 24.0,
            difficulty: 3.0,
            intervalDays: 21,
            repetitions: 4,
            lapses: 0,
            correctStreak: 4,
            totalReviews: 4,
            totalCorrect: 4,
            avgResponseMs: 1400,
            lastReviewedAt: nowMs - 3 * DAY_MS,
            nextReviewAt: nowMs + 18 * DAY_MS,
          });
          // Satisfy Multi-Channel Mastery Gate for script items (>= 2 passed SkillPillar channels)
          for (const pillar of SCRIPT_MASTERED_PILLARS) {
            logRows.push({
              itemId: target.id,
              skillPillar: pillar,
              rating: 4,
              isCorrect: 1,
              responseTimeMs: 1400,
              reviewedAt: nowMs - 3 * DAY_MS,
            });
          }
        } else if (mastery === "review") {
          cardRows.push({
            itemId: target.id,
            itemType: target.itemType,
            status: "review",
            easinessFactor: 2.6,
            stability: 8.0,
            difficulty: 4.0,
            intervalDays: 8,
            repetitions: 3,
            lapses: 0,
            correctStreak: 3,
            totalReviews: 3,
            totalCorrect: 3,
            avgResponseMs: 1800,
            lastReviewedAt: nowMs - 2 * DAY_MS,
            nextReviewAt: nowMs + 6 * DAY_MS,
          });
          logRows.push({
            itemId: target.id,
            skillPillar: "serto_reading",
            rating: 3,
            isCorrect: 1,
            responseTimeMs: 1800,
            reviewedAt: nowMs - 2 * DAY_MS,
          });
        } else {
          cardRows.push({
            itemId: target.id,
            itemType: target.itemType,
            status: "learning",
            easinessFactor: 2.5,
            stability: 1.5,
            difficulty: 5.0,
            intervalDays: 1,
            repetitions: 1,
            lapses: 0,
            correctStreak: 1,
            totalReviews: 1,
            totalCorrect: 1,
            avgResponseMs: 2200,
            lastReviewedAt: nowMs - DAY_MS,
            nextReviewAt: nowMs + DAY_MS,
          });
          logRows.push({
            itemId: target.id,
            skillPillar: "serto_reading",
            rating: 3,
            isCorrect: 1,
            responseTimeMs: 2200,
            reviewedAt: nowMs - DAY_MS,
          });
        }
      });
    }

    if (examState === "passed") {
      examRows.push({
        examKey: SCRIPT_PHASE_EXAM_KEY,
        examType: "script_phase",
        passed: 1,
        bestScore: mastery === "mastered" ? 96 : 92,
        attempts: 1,
        needsRemediation: 0,
        remediationWordIdsJson: "[]",
        passedAt: nowMs - DAY_MS,
      });
    } else if (examState === "needs_remediation") {
      const remediationIds = scriptTargets.slice(0, 5).map((t) => t.id);
      examRows.push({
        examKey: SCRIPT_PHASE_EXAM_KEY,
        examType: "script_phase",
        passed: 0,
        bestScore: 65,
        attempts: 1,
        needsRemediation: 1,
        remediationWordIdsJson: JSON.stringify(remediationIds),
        passedAt: null,
      });
    }

    return seededScriptCardsCount;
  }

  private buildDailyActivityRows(
    profile: ResolvedDevExperienceProfile,
    nowDate: Date
  ): (typeof dailyActivity.$inferInsert)[] {
    const { totalXp, todayXp, streakDays } = profile;

    if (streakDays === 0) {
      if (totalXp === 0) return [];
      const rows: (typeof dailyActivity.$inferInsert)[] = [];
      const remaining = totalXp - todayXp;
      if (remaining > 0) {
        // Place historical XP 3 days ago so currentStreak stays 0 when todayXp === 0
        rows.push({
          dateIso: addDaysToDate(nowDate, -3),
          studySeconds: Math.max(60, Math.round(remaining * 2)),
          reviewsCompleted: Math.max(1, Math.round(remaining / 8)),
          lessonsCompleted: 1,
          xpEarned: remaining,
        });
      }
      if (todayXp > 0) {
        rows.push({
          dateIso: formatIsoDate(nowDate),
          studySeconds: Math.max(60, Math.round(todayXp * 2)),
          reviewsCompleted: Math.max(1, Math.round(todayXp / 8)),
          lessonsCompleted: 1,
          xpEarned: todayXp,
        });
      }
      return rows;
    }

    if (streakDays === 1) {
      return [
        {
          dateIso: formatIsoDate(nowDate),
          studySeconds: Math.max(60, Math.round(totalXp * 2)),
          reviewsCompleted: Math.max(1, Math.round(totalXp / 8)),
          lessonsCompleted: 1,
          xpEarned: totalXp,
        },
      ];
    }

    const priorDays = streakDays - 1;
    const remainingXp = Math.max(0, totalXp - todayXp);
    const basePerPriorDay = Math.floor(remainingXp / priorDays);
    const remainder = remainingXp - basePerPriorDay * priorDays;
    const rows: (typeof dailyActivity.$inferInsert)[] = [];

    for (let offset = streakDays - 1; offset >= 1; offset--) {
      const isEarliest = offset === streakDays - 1;
      const xpForDay = basePerPriorDay + (isEarliest ? remainder : 0);
      rows.push({
        dateIso: addDaysToDate(nowDate, -offset),
        studySeconds: Math.max(60, Math.round(xpForDay * 2)),
        reviewsCompleted: Math.max(1, Math.round(xpForDay / 8)),
        lessonsCompleted: 1,
        xpEarned: xpForDay,
      });
    }

    rows.push({
      dateIso: formatIsoDate(nowDate),
      studySeconds: Math.max(60, Math.round(todayXp * 2)),
      reviewsCompleted: Math.max(1, Math.round(todayXp / 8)),
      lessonsCompleted: todayXp > 0 ? 1 : 0,
      xpEarned: todayXp,
    });

    return rows;
  }
}
