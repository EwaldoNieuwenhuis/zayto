import {
  ActiveExamSessionSummary,
  examRepository,
  ExamResultRow,
  PersistedExamSession,
  wordRepository,
} from "../../core/db/repositories";
import { ExamType, WordRow } from "../schema";

export type { ExamType, ExamResultRow, PersistedExamSession, ActiveExamSessionSummary };

export function getExamResult(examKey: string): ExamResultRow | null {
  return examRepository.getResult(examKey);
}

export function getAllExamResults(): Record<string, ExamResultRow> {
  return examRepository.getAllResults();
}

export function recordExamOutcome(params: {
  examKey: string;
  examType: ExamType;
  passed: boolean;
  scorePct: number;
  missedWordIds: string[];
}): ExamResultRow {
  return examRepository.recordOutcome(params);
}

export function clearExamRemediation(examKey: string): void {
  examRepository.clearRemediation(examKey);
}

export function getActiveExamSession(examKey: string): PersistedExamSession | null {
  return examRepository.getActiveSession(examKey);
}

export function getActiveExamSessionSummaries(): ActiveExamSessionSummary[] {
  return examRepository.getActiveSessionSummaries();
}

export function saveActiveExamSession(session: PersistedExamSession): void {
  examRepository.saveActiveSession(session);
}

export function clearActiveExamSession(examKey: string): void {
  examRepository.clearActiveSession(examKey);
}

export function getWordsByIds(wordIds: string[]): WordRow[] {
  return wordRepository.getByIds(wordIds);
}
