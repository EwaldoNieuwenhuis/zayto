import { getRawSqlite } from "../client";
import { WordRow } from "../schema";

export type ExamType = "chapter" | "phase";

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
  status: "in_progress" | "abandoned" | "completed";
}

function mapExamResult(r: any): ExamResultRow {
  let remIds: string[] = [];
  try {
    remIds = JSON.parse(r.remediation_word_ids_json || "[]");
  } catch {
    remIds = [];
  }
  return {
    examKey: r.exam_key,
    examType: r.exam_type as ExamType,
    passed: Boolean(r.passed),
    bestScore: r.best_score ?? 0,
    attempts: r.attempts ?? 0,
    needsRemediation: Boolean(r.needs_remediation),
    remediationWordIds: remIds,
    passedAt: r.passed_at ?? null,
  };
}

export function getExamResult(examKey: string): ExamResultRow | null {
  const rawDb = getRawSqlite();
  const row = rawDb.getFirstSync<any>(
    `SELECT * FROM exam_results WHERE exam_key = ?`,
    [examKey]
  );
  return row ? mapExamResult(row) : null;
}

export function getAllExamResults(): Record<string, ExamResultRow> {
  const rawDb = getRawSqlite();
  const rows = rawDb.getAllSync<any>(`SELECT * FROM exam_results`);
  const map: Record<string, ExamResultRow> = {};
  for (const r of rows) {
    const mapped = mapExamResult(r);
    map[mapped.examKey] = mapped;
  }
  return map;
}

export function recordExamOutcome(params: {
  examKey: string;
  examType: ExamType;
  passed: boolean;
  scorePct: number;
  missedWordIds: string[];
}): ExamResultRow {
  const rawDb = getRawSqlite();
  const existing = getExamResult(params.examKey);

  const nextPassed = Boolean(existing?.passed || params.passed);
  const nextBest = Math.max(existing?.bestScore ?? 0, params.scorePct);
  const nextAttempts = (existing?.attempts ?? 0) + 1;
  const needsRemediation = !params.passed;
  const remediationIds = params.passed ? [] : params.missedWordIds;
  const passedAt = params.passed
    ? existing?.passedAt ?? Date.now()
    : existing?.passedAt ?? null;

  rawDb.runSync(
    `INSERT INTO exam_results (
      exam_key, exam_type, passed, best_score, attempts,
      needs_remediation, remediation_word_ids_json, passed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(exam_key) DO UPDATE SET
      passed = excluded.passed,
      best_score = excluded.best_score,
      attempts = excluded.attempts,
      needs_remediation = excluded.needs_remediation,
      remediation_word_ids_json = excluded.remediation_word_ids_json,
      passed_at = excluded.passed_at`,
    [
      params.examKey,
      params.examType,
      nextPassed ? 1 : 0,
      nextBest,
      nextAttempts,
      needsRemediation ? 1 : 0,
      JSON.stringify(remediationIds),
      passedAt,
    ]
  );

  clearActiveExamSession(params.examKey);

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

export function clearExamRemediation(examKey: string): void {
  const rawDb = getRawSqlite();
  rawDb.runSync(
    `UPDATE exam_results SET needs_remediation = 0, remediation_word_ids_json = '[]' WHERE exam_key = ?`,
    [examKey]
  );
}

export function getActiveExamSession(
  examKey: string
): PersistedExamSession | null {
  const rawDb = getRawSqlite();
  const row = rawDb.getFirstSync<any>(
    `SELECT * FROM exam_sessions WHERE exam_key = ? AND status = 'in_progress'`,
    [examKey]
  );
  if (!row) return null;
  return {
    examKey: row.exam_key,
    examType: row.exam_type as ExamType,
    questionsJson: row.questions_json,
    answersJson: row.answers_json,
    currentIndex: row.current_index,
    leaveWarnings: row.leave_warnings,
    startedAt: row.started_at,
    timeLimitSec: row.time_limit_sec,
    status: row.status,
  };
}

export function saveActiveExamSession(session: PersistedExamSession): void {
  const rawDb = getRawSqlite();
  rawDb.runSync(
    `INSERT INTO exam_sessions (
      exam_key, exam_type, questions_json, answers_json,
      current_index, leave_warnings, started_at, time_limit_sec, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(exam_key) DO UPDATE SET
      questions_json = excluded.questions_json,
      answers_json = excluded.answers_json,
      current_index = excluded.current_index,
      leave_warnings = excluded.leave_warnings,
      started_at = excluded.started_at,
      time_limit_sec = excluded.time_limit_sec,
      status = excluded.status`,
    [
      session.examKey,
      session.examType,
      session.questionsJson,
      session.answersJson,
      session.currentIndex,
      session.leaveWarnings,
      session.startedAt,
      session.timeLimitSec,
      session.status,
    ]
  );
}

export function clearActiveExamSession(examKey: string): void {
  const rawDb = getRawSqlite();
  rawDb.runSync(`DELETE FROM exam_sessions WHERE exam_key = ?`, [examKey]);
}

export function getWordsByIds(wordIds: string[]): WordRow[] {
  if (!wordIds.length) return [];
  const rawDb = getRawSqlite();
  const placeholders = wordIds.map(() => "?").join(", ");
  const rows = rawDb.getAllSync<any>(
    `SELECT * FROM words WHERE id IN (${placeholders})`,
    wordIds
  );
  return rows.map((r) => ({
    id: r.id,
    lessonId: r.lesson_id,
    suraytLat: r.surayt_lat,
    suraytLatSearch: r.surayt_lat_search,
    suraytSerto: r.surayt_serto,
    suraytSertoUnvocalized: r.surayt_serto_unvocalized,
    rootRadicals: r.root_radicals,
    partOfSpeech: r.part_of_speech,
    gender: r.gender,
    pluralLat: r.plural_lat,
    pluralSerto: r.plural_serto,
    translationNl: r.translation_nl,
    translationEn: r.translation_en,
    translationDe: r.translation_de,
    audioUrl: r.audio_url,
    audioLocal: r.audio_local,
    cefrLevel: r.cefr_level,
    category: r.category,
  }));
}
