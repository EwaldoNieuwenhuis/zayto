import { and, eq } from "drizzle-orm";
import {
  examResults,
  ExamResultDbRow,
  examSessions,
  ExamSessionStatus,
  ExamType,
} from "../../../db/schema";
import { BaseRepository } from "./BaseRepository";

export interface ExamResultRow {
  examKey: string;
  examType: ExamType;
  passed: boolean;
  bestScore: number;
  attempts: number;
  needsRemediation: boolean;
  remediationWordIds: string[];
  passedAt: number | null;
}

export interface PersistedExamSession {
  examKey: string;
  examType: ExamType;
  questionsJson: string;
  answersJson: string;
  currentIndex: number;
  leaveWarnings: number;
  startedAt: number;
  timeLimitSec: number;
  status: ExamSessionStatus;
}

export interface ActiveExamSessionSummary {
  examKey: string;
  examType: ExamType;
  currentIndex: number;
  totalQuestions: number;
  leaveWarnings: number;
  startedAt: number;
  timeLimitSec: number;
  status: ExamSessionStatus;
}

export class ExamRepository extends BaseRepository {
  private mapResult(row: ExamResultDbRow): ExamResultRow {
    let remIds: string[] = [];
    try {
      remIds = JSON.parse(row.remediationWordIdsJson || "[]");
    } catch {
      remIds = [];
    }
    return {
      examKey: row.examKey,
      examType: row.examType,
      passed: Boolean(row.passed),
      bestScore: row.bestScore,
      attempts: row.attempts,
      needsRemediation: Boolean(row.needsRemediation),
      remediationWordIds: remIds,
      passedAt: row.passedAt ?? null,
    };
  }

  getResult(examKey: string): ExamResultRow | null {
    const row = this.db.select().from(examResults).where(eq(examResults.examKey, examKey)).get();
    return row ? this.mapResult(row) : null;
  }

  getAllResults(): Record<string, ExamResultRow> {
    const rows = this.db.select().from(examResults).all();
    const map: Record<string, ExamResultRow> = {};
    for (const r of rows) {
      const mapped = this.mapResult(r);
      map[mapped.examKey] = mapped;
    }
    return map;
  }

  recordOutcome(params: {
    examKey: string;
    examType: ExamType;
    passed: boolean;
    scorePct: number;
    missedWordIds: string[];
  }): ExamResultRow {
    const existing = this.getResult(params.examKey);

    const nextPassed = Boolean(existing?.passed || params.passed);
    const nextBest = Math.max(existing?.bestScore ?? 0, params.scorePct);
    const nextAttempts = (existing?.attempts ?? 0) + 1;
    const needsRemediation = !nextPassed;
    const remediationIds = nextPassed ? [] : params.missedWordIds;
    const passedAt = params.passed
      ? (existing?.passedAt ?? Date.now())
      : (existing?.passedAt ?? null);

    this.db
      .insert(examResults)
      .values({
        examKey: params.examKey,
        examType: params.examType,
        passed: nextPassed ? 1 : 0,
        bestScore: nextBest,
        attempts: nextAttempts,
        needsRemediation: needsRemediation ? 1 : 0,
        remediationWordIdsJson: JSON.stringify(remediationIds),
        passedAt,
      })
      .onConflictDoUpdate({
        target: examResults.examKey,
        set: {
          passed: nextPassed ? 1 : 0,
          bestScore: nextBest,
          attempts: nextAttempts,
          needsRemediation: needsRemediation ? 1 : 0,
          remediationWordIdsJson: JSON.stringify(remediationIds),
          passedAt,
        },
      })
      .run();

    this.clearActiveSession(params.examKey);

    return {
      examKey: params.examKey,
      examType: params.examType,
      passed: nextPassed,
      bestScore: nextBest,
      attempts: nextAttempts,
      needsRemediation,
      remediationWordIds: remediationIds,
      passedAt,
    };
  }

  clearRemediation(examKey: string): void {
    this.db
      .update(examResults)
      .set({
        needsRemediation: 0,
        remediationWordIdsJson: "[]",
      })
      .where(eq(examResults.examKey, examKey))
      .run();
  }

  getActiveSession(examKey: string): PersistedExamSession | null {
    const row = this.db
      .select()
      .from(examSessions)
      .where(and(eq(examSessions.examKey, examKey), eq(examSessions.status, "in_progress")))
      .get();

    if (!row) return null;
    return {
      examKey: row.examKey,
      examType: row.examType,
      questionsJson: row.questionsJson,
      answersJson: row.answersJson,
      currentIndex: row.currentIndex,
      leaveWarnings: row.leaveWarnings,
      startedAt: row.startedAt,
      timeLimitSec: row.timeLimitSec,
      status: row.status,
    };
  }

  getActiveSessionSummaries(): ActiveExamSessionSummary[] {
    const rows = this.db
      .select({
        examKey: examSessions.examKey,
        examType: examSessions.examType,
        questionsJson: examSessions.questionsJson,
        currentIndex: examSessions.currentIndex,
        leaveWarnings: examSessions.leaveWarnings,
        startedAt: examSessions.startedAt,
        timeLimitSec: examSessions.timeLimitSec,
        status: examSessions.status,
      })
      .from(examSessions)
      .where(eq(examSessions.status, "in_progress"))
      .all();

    return rows.map((row) => {
      let totalQuestions = row.examType === "phase" ? 20 : 12;
      try {
        const parsed = JSON.parse(row.questionsJson);
        if (Array.isArray(parsed) && parsed.length > 0) {
          totalQuestions = parsed.length;
        }
      } catch {
        // Fallback to default question count
      }
      return {
        examKey: row.examKey,
        examType: row.examType,
        currentIndex: row.currentIndex,
        totalQuestions,
        leaveWarnings: row.leaveWarnings,
        startedAt: row.startedAt,
        timeLimitSec: row.timeLimitSec,
        status: row.status,
      };
    });
  }

  saveActiveSession(session: PersistedExamSession): void {
    this.db
      .insert(examSessions)
      .values({
        examKey: session.examKey,
        examType: session.examType,
        questionsJson: session.questionsJson,
        answersJson: session.answersJson,
        currentIndex: session.currentIndex,
        leaveWarnings: session.leaveWarnings,
        startedAt: session.startedAt,
        timeLimitSec: session.timeLimitSec,
        status: session.status,
      })
      .onConflictDoUpdate({
        target: examSessions.examKey,
        set: {
          questionsJson: session.questionsJson,
          answersJson: session.answersJson,
          currentIndex: session.currentIndex,
          leaveWarnings: session.leaveWarnings,
          startedAt: session.startedAt,
          timeLimitSec: session.timeLimitSec,
          status: session.status,
        },
      })
      .run();
  }

  clearActiveSession(examKey: string): void {
    this.db.delete(examSessions).where(eq(examSessions.examKey, examKey)).run();
  }
}
