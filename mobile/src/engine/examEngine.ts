import { getRawSqlite } from "../db/client";
import { SentenceRow, WordRow } from "../db/schema";
import { ExamType } from "../db/queries/exams";
import { LEARNING_PHASES } from "./learningPathMeta";
import {
  buildSertoTileChunks,
  pickPhonologicalDistractors,
  splitSertoGraphemes,
} from "./suraytLinguistics";

export type ExamPillar = "serto_reading" | "listening" | "production";

export type ExamQuestionType =
  | "serto_only_to_nl"
  | "audio_only"
  | "dialogue_listen"
  | "nl_to_surayt_type"
  | "serto_tile_build";

export interface ExamOption {
  id: string;
  wordId: string;
  labelPrimary: string;
  isCorrect: boolean;
}

export interface ExamQuestion {
  id: string;
  type: ExamQuestionType;
  pillar: ExamPillar;
  word: WordRow;
  sentence?: SentenceRow;
  options: ExamOption[];
  extraDistractorTiles?: string[];
}

export interface ExamAnswer {
  questionId: string;
  wordId: string;
  pillar: ExamPillar;
  isCorrect: boolean;
  responseTimeMs: number;
  timedOut?: boolean;
}

export interface PillarScore {
  pillar: ExamPillar;
  label: string;
  correct: number;
  total: number;
  pct: number;
  passed: boolean;
}

export interface ExamEvaluation {
  totalCorrect: number;
  totalQuestions: number;
  totalPct: number;
  passed: boolean;
  pillarScores: PillarScore[];
  missedWordIds: string[];
  missedQuestions: ExamQuestion[];
}

export interface GeneratedExam {
  examKey: string;
  examType: ExamType;
  title: string;
  subtitle: string;
  timeLimitSec: number;
  targetLessonId: string;
  questions: ExamQuestion[];
}

const PILLAR_LABELS: Record<ExamPillar, string> = {
  serto_reading: "Serto lezen",
  listening: "Luisteren",
  production: "Productie",
};

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function mapRawWord(r: any): WordRow {
  return {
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
  };
}

function mapRawSentence(s: any): SentenceRow {
  return {
    id: s.id,
    lessonId: s.lesson_id,
    suraytLat: s.surayt_lat,
    suraytSerto: s.surayt_serto,
    suraytSertoUnvocalized: s.surayt_serto_unvocalized,
    translationNl: s.translation_nl,
    translationEn: s.translation_en,
    translationDe: s.translation_de,
    cefrLevel: s.cefr_level,
    category: s.category,
    audioUrl: s.audio_url,
    audioLocal: s.audio_local,
    wordTokensJson: s.word_tokens_json,
  };
}

/**
 * Kiest 3 afleiders voor een toetsvraag zonder hergebruik binnen dezelfde toets.
 * Gebruikt fonologische gelijkenis voor luistervragen en woordsoort/lengte voor lezen.
 */
function buildExamOptions(
  target: WordRow,
  pool: WordRow[],
  usePhonological: boolean,
  usedOptionWordIds: Set<string>,
  qSeq: number
): ExamOption[] {
  const unusedPool = pool.filter(
    (w) => w.id !== target.id && !usedOptionWordIds.has(w.id)
  );
  const effectivePool = unusedPool.length >= 6 ? unusedPool : pool;

  let distractors: WordRow[] = [];
  if (usePhonological) {
    distractors = pickPhonologicalDistractors(target, effectivePool, 3);
  } else {
    const targetNl = target.translationNl.trim().toLowerCase();
    const targetLat = target.suraytLat.trim().toLowerCase();
    const seenNl = new Set<string>([targetNl]);
    const seenLat = new Set<string>([targetLat]);

    // Geef voorkeur aan zelfde woordsoort (partOfSpeech) en vergelijkbare lengte
    const candidates = shuffle(effectivePool).sort((a, b) => {
      const posA = a.partOfSpeech && a.partOfSpeech === target.partOfSpeech ? 1 : 0;
      const posB = b.partOfSpeech && b.partOfSpeech === target.partOfSpeech ? 1 : 0;
      if (posB !== posA) return posB - posA;
      const lenDiffA = Math.abs(a.translationNl.length - target.translationNl.length);
      const lenDiffB = Math.abs(b.translationNl.length - target.translationNl.length);
      return lenDiffA - lenDiffB;
    });

    for (const c of candidates) {
      if (c.id === target.id) continue;
      const nlKey = c.translationNl.trim().toLowerCase();
      const latKey = c.suraytLat.trim().toLowerCase();
      if (!nlKey || !latKey || seenNl.has(nlKey) || seenLat.has(latKey)) continue;
      seenNl.add(nlKey);
      seenLat.add(latKey);
      distractors.push(c);
      if (distractors.length === 3) break;
    }
  }

  // Fallback als de ongebruikte pool net te krap was
  if (distractors.length < 3) {
    const seenIds = new Set([target.id, ...distractors.map((d) => d.id)]);
    const seenNl = new Set([
      target.translationNl.trim().toLowerCase(),
      ...distractors.map((d) => d.translationNl.trim().toLowerCase()),
    ]);
    for (const c of shuffle(pool)) {
      if (seenIds.has(c.id)) continue;
      const nlKey = c.translationNl.trim().toLowerCase();
      if (!nlKey || seenNl.has(nlKey)) continue;
      seenIds.add(c.id);
      seenNl.add(nlKey);
      distractors.push(c);
      if (distractors.length === 3) break;
    }
  }

  for (const d of distractors) {
    usedOptionWordIds.add(d.id);
  }
  usedOptionWordIds.add(target.id);

  return shuffle([target, ...distractors]).map((w, idx) => ({
    id: `exopt_${qSeq}_${idx}_${w.id}`,
    wordId: w.id,
    labelPrimary: w.translationNl,
    isCorrect: w.id === target.id,
  }));
}

function buildDialogueExamOptions(
  target: SentenceRow,
  allSentences: SentenceRow[],
  qSeq: number
): ExamOption[] {
  const seen = new Set<string>([target.translationNl.trim().toLowerCase()]);
  const distractors: SentenceRow[] = [];
  for (const s of shuffle(allSentences)) {
    if (s.id === target.id) continue;
    const key = s.translationNl.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    distractors.push(s);
    if (distractors.length === 3) break;
  }
  return shuffle([target, ...distractors]).map((s, idx) => ({
    id: `exdopt_${qSeq}_${idx}_${s.id}`,
    wordId: s.id,
    labelPrimary: s.translationNl,
    isCorrect: s.id === target.id,
  }));
}

/**
 * Kiest 2 overtuigende extra Serto-afleidertegels uit andere woorden in het hoofdstuk
 * zodat eliminatie-gokken in SertoTileBuilder onmogelijk is.
 */
function pickExtraSertoDistractorTiles(
  target: WordRow,
  pool: WordRow[],
  count = 2
): string[] {
  const targetChunks = buildSertoTileChunks(target.suraytSerto);
  const targetRawSet = new Set(targetChunks.map((c) => c.raw));
  const wantSingle = splitSertoGraphemes(target.suraytSerto).length <= 4;

  const extras: string[] = [];
  for (const cand of shuffle(pool)) {
    if (cand.id === target.id) continue;
    const candChunks = buildSertoTileChunks(cand.suraytSerto);
    for (const chunk of shuffle(candChunks)) {
      const chunkLen = splitSertoGraphemes(chunk.raw).length;
      if (wantSingle && chunkLen > 1) continue;
      if (!wantSingle && chunkLen < 2 && candChunks.length > 2) continue;
      if (targetRawSet.has(chunk.raw) || extras.includes(chunk.raw)) continue;
      extras.push(chunk.raw);
      if (extras.length >= count) return extras;
    }
  }

  // Fallback: pak willekeurige unieke chunks uit de pool
  for (const cand of shuffle(pool)) {
    if (cand.id === target.id) continue;
    for (const chunk of buildSertoTileChunks(cand.suraytSerto)) {
      if (!targetRawSet.has(chunk.raw) && !extras.includes(chunk.raw)) {
        extras.push(chunk.raw);
        if (extras.length >= count) return extras;
      }
    }
  }
  return extras;
}

function buildQuestionForWord(
  word: WordRow,
  desiredType: ExamQuestionType,
  pool: WordRow[],
  usedOptionWordIds: Set<string>,
  qSeq: number
): ExamQuestion {
  let type = desiredType;
  const graphemes = splitSertoGraphemes(word.suraytSerto);

  if (type === "serto_tile_build" && (graphemes.length < 2 || graphemes.length > 9)) {
    type = "nl_to_surayt_type";
  }
  if (type === "audio_only" && !word.audioUrl) {
    type = "serto_only_to_nl";
  }

  if (type === "serto_tile_build") {
    return {
      id: `q_${qSeq}_${type}_${word.id}`,
      type,
      pillar: "production",
      word,
      options: [],
      extraDistractorTiles: pickExtraSertoDistractorTiles(word, pool, 2),
    };
  }

  if (type === "nl_to_surayt_type") {
    return {
      id: `q_${qSeq}_${type}_${word.id}`,
      type,
      pillar: "production",
      word,
      options: [],
    };
  }

  const isAudio = type === "audio_only";
  return {
    id: `q_${qSeq}_${type}_${word.id}`,
    type,
    pillar: isAudio ? "listening" : "serto_reading",
    word,
    options: buildExamOptions(word, pool, isAudio, usedOptionWordIds, qSeq),
  };
}

/**
 * Genereert een Hoofdstuktoets (12 vragen, 4 minuten):
 * - Tot 50% zwakste woorden (lapses DESC, avg_response_ms DESC)
 * - 2-3 spiraal-woorden uit eerdere hoofdstukken (indien order_index > 1)
 * - >= 50% open productie (6 productie: typen + Serto-tegelbouwer met 2 extra afleiders,
 *   3 puur Serto lezen, 3 puur luisteren)
 * - Roteert modaliteiten per poging (attemptNumber)
 */
export function generateChapterExam(
  lessonId: string,
  attemptNumber = 0
): GeneratedExam | null {
  const rawDb = getRawSqlite();
  const lesson = rawDb.getFirstSync<any>(
    `SELECT * FROM lessons WHERE id = ?`,
    [lessonId]
  );
  if (!lesson) return null;

  const chapterRows = rawDb.getAllSync<any>(
    `
    SELECT
      w.*,
      COALESCE(c.lapses, 0) AS srs_lapses,
      COALESCE(c.avg_response_ms, 0) AS srs_avg_ms,
      COALESCE(c.repetitions, 0) AS srs_reps
    FROM words w
    LEFT JOIN srs_cards c ON c.item_id = w.id
    WHERE w.lesson_id = ?
    ORDER BY
      COALESCE(c.lapses, 0) DESC,
      COALESCE(c.avg_response_ms, 0) DESC,
      COALESCE(c.repetitions, 0) ASC
    `,
    [lessonId]
  );
  if (!chapterRows.length) return null;

  const chapterWords = chapterRows.map(mapRawWord);

  // Spiraal-woorden uit eerdere hoofdstukken (alleen als order_index > 1)
  let spiralWords: WordRow[] = [];
  if (lesson.order_index > 1) {
    const spiralRows = rawDb.getAllSync<any>(
      `
      SELECT w.*
      FROM words w
      INNER JOIN lessons l ON l.id = w.lesson_id
      LEFT JOIN srs_cards c ON c.item_id = w.id
      WHERE l.order_index < ?
      ORDER BY
        COALESCE(c.lapses, 0) DESC,
        RANDOM()
      LIMIT 3
      `,
      [lesson.order_index]
    );
    spiralWords = spiralRows.map(mapRawWord);
  }

  // Uitgebreide afleider-pool (hoofdstuk + zelfde CEFR-niveau) zodat opties nooit herhaald worden
  const extraPoolRows = rawDb.getAllSync<any>(
    `SELECT * FROM words WHERE lesson_id != ? AND cefr_level = ? ORDER BY RANDOM() LIMIT 40`,
    [lessonId, lesson.cefr_level]
  );
  const distractorPool = [...chapterWords, ...extraPoolRows.map(mapRawWord)];

  // Kies 12 doelwoorden: tot 6 zwakste + 2-3 spiraal + rest willekeurig uit hoofdstuk
  const selected: WordRow[] = [];
  const selectedIds = new Set<string>();

  const addUnique = (w: WordRow) => {
    if (!selectedIds.has(w.id)) {
      selectedIds.add(w.id);
      selected.push(w);
    }
  };

  const weakCount = Math.min(6, Math.ceil(chapterWords.length * 0.5));
  for (const w of chapterWords.slice(0, weakCount)) {
    addUnique(w);
  }

  for (const sw of spiralWords.slice(0, 2)) {
    if (selected.length < 12) addUnique(sw);
  }

  for (const w of shuffle(chapterWords.slice(weakCount))) {
    if (selected.length >= 12) break;
    addUnique(w);
  }

  // Fallback als een hoofdstuk minder dan 12 woorden heeft
  if (selected.length < 12) {
    for (const w of shuffle(distractorPool)) {
      if (selected.length >= 12) break;
      addUnique(w);
    }
  }

  // 12 modaliteiten: 6 productie (3 typen, 3 Serto-tegels), 3 Serto lezen, 3 luisteren
  const baseModalities: ExamQuestionType[] = [
    "serto_only_to_nl",
    "audio_only",
    "nl_to_surayt_type",
    "serto_tile_build",
    "serto_only_to_nl",
    "audio_only",
    "nl_to_surayt_type",
    "serto_tile_build",
    "serto_only_to_nl",
    "audio_only",
    "nl_to_surayt_type",
    "serto_tile_build",
  ];

  // Roteer de modaliteiten op basis van pogingnummer zodat een herkansing andere vraagvormen geeft
  const shift = (attemptNumber * 3) % baseModalities.length;
  const rotatedModalities = [
    ...baseModalities.slice(shift),
    ...baseModalities.slice(0, shift),
  ];

  const orderedWords = shuffle(selected.slice(0, 12));
  const usedOptionWordIds = new Set<string>();

  const questions = orderedWords.map((word, idx) =>
    buildQuestionForWord(
      word,
      rotatedModalities[idx % rotatedModalities.length],
      distractorPool,
      usedOptionWordIds,
      idx + 1
    )
  );

  return {
    examKey: `chapter_${lessonId}`,
    examType: "chapter",
    title: `Hoofdstuktoets · Les ${lesson.order_index}`,
    subtitle: lesson.title_nl,
    timeLimitSec: 240,
    targetLessonId: lessonId,
    questions,
  };
}

/**
 * Genereert een cumulatieve Fasetoets (20 vragen, 7 minuten) over de 4 hoofdstukken in een fase:
 * - 18 gemixte woorden uit de 4 hoofdstukken (10 open productie, 4 Serto lezen, 4 luisteren)
 * - 2 echte dialoog-luistervragen uit de hoofdstukzinnen van die fase
 */
export function generatePhaseExam(
  phaseId: number,
  attemptNumber = 0
): GeneratedExam | null {
  const phase = LEARNING_PHASES.find((p) => p.id === phaseId);
  if (!phase) return null;

  const rawDb = getRawSqlite();
  const phaseLessons = rawDb.getAllSync<any>(
    `SELECT * FROM lessons WHERE order_index >= ? AND order_index <= ? ORDER BY order_index ASC`,
    [phase.minOrder, phase.maxOrder]
  );
  if (!phaseLessons.length) return null;

  const lessonIds = phaseLessons.map((l) => l.id as string);
  const placeholders = lessonIds.map(() => "?").join(", ");

  const wordRows = rawDb.getAllSync<any>(
    `
    SELECT
      w.*,
      COALESCE(c.lapses, 0) AS srs_lapses,
      COALESCE(c.avg_response_ms, 0) AS srs_avg_ms
    FROM words w
    LEFT JOIN srs_cards c ON c.item_id = w.id
    WHERE w.lesson_id IN (${placeholders})
    ORDER BY
      COALESCE(c.lapses, 0) DESC,
      COALESCE(c.avg_response_ms, 0) DESC,
      RANDOM()
    `,
    lessonIds
  );
  if (!wordRows.length) return null;

  const phaseWords = wordRows.map(mapRawWord);

  // Selecteer 18 woorden: eerst zwakste + gelijkmatig verdeeld over de 4 hoofdstukken
  const selected: WordRow[] = [];
  const selectedIds = new Set<string>();
  const addUnique = (w: WordRow) => {
    if (!selectedIds.has(w.id)) {
      selectedIds.add(w.id);
      selected.push(w);
    }
  };

  for (const w of phaseWords.slice(0, 8)) {
    addUnique(w);
  }
  for (const lid of lessonIds) {
    const perLesson = shuffle(phaseWords.filter((w) => w.lessonId === lid));
    for (const w of perLesson.slice(0, 3)) {
      if (selected.length < 18) addUnique(w);
    }
  }
  for (const w of shuffle(phaseWords)) {
    if (selected.length >= 18) break;
    addUnique(w);
  }

  // Dialoogzinnen met audio en NL-vertaling uit de 4 hoofdstukken
  const rawSents = rawDb.getAllSync<any>(
    `SELECT * FROM sentences WHERE lesson_id IN (${placeholders}) AND audio_url IS NOT NULL AND TRIM(translation_nl) != ''`,
    lessonIds
  );
  const phaseSentences = rawSents.map(mapRawSentence);
  const hasDialogues = phaseSentences.length >= 4;

  const wordCount = hasDialogues ? 18 : 20;
  const baseModalities: ExamQuestionType[] = [
    "serto_only_to_nl",
    "audio_only",
    "nl_to_surayt_type",
    "serto_tile_build",
    "nl_to_surayt_type",
    "serto_only_to_nl",
    "audio_only",
    "serto_tile_build",
    "nl_to_surayt_type",
    "serto_tile_build",
    "serto_only_to_nl",
    "audio_only",
    "nl_to_surayt_type",
    "serto_tile_build",
    "nl_to_surayt_type",
    "serto_only_to_nl",
    "audio_only",
    "serto_tile_build",
    "audio_only",
    "nl_to_surayt_type",
  ];

  const shift = (attemptNumber * 5) % wordCount;
  const rotatedModalities = [
    ...baseModalities.slice(shift, wordCount),
    ...baseModalities.slice(0, shift),
  ];

  const usedOptionWordIds = new Set<string>();
  const questions: ExamQuestion[] = shuffle(selected.slice(0, wordCount)).map(
    (word, idx) =>
      buildQuestionForWord(
        word,
        rotatedModalities[idx % rotatedModalities.length],
        phaseWords,
        usedOptionWordIds,
        idx + 1
      )
  );

  // Voeg 2 echte dialoog-luistervragen toe aan het eind
  if (hasDialogues) {
    const pickedSents = shuffle(phaseSentences).slice(0, 2);
    pickedSents.forEach((sent, idx) => {
      const seq = questions.length + 1;
      questions.push({
        id: `q_${seq}_dialogue_${sent.id}_${idx}`,
        type: "dialogue_listen",
        pillar: "listening",
        word: selected[0],
        sentence: sent,
        options: buildDialogueExamOptions(sent, phaseSentences, seq),
      });
    });
  }

  return {
    examKey: `phase_${phase.id}`,
    examType: "phase",
    title: `Fasetoets ${phase.id} · ${phase.title}`,
    subtitle: `Hoofdstuk ${phase.minOrder} t/m ${phase.maxOrder} (${phase.cefrLabel})`,
    timeLimitSec: 420,
    targetLessonId: phaseLessons[phaseLessons.length - 1].id,
    questions,
  };
}

/**
 * Vervangt de huidige vraag na een anti-cheat gebeurtenis (app naar achtergrond / split-screen)
 * door een nog niet gebruikt woord uit hetzelfde hoofdstuk of dezelfde fase.
 */
export function buildReplacementQuestion(
  current: ExamQuestion,
  existingQuestions: ExamQuestion[],
  examType: ExamType,
  targetId: string
): ExamQuestion {
  const rawDb = getRawSqlite();
  const usedWordIds = new Set(existingQuestions.map((q) => q.word.id));

  let candidateRows: any[] = [];
  if (examType === "chapter") {
    candidateRows = rawDb.getAllSync<any>(
      `SELECT * FROM words WHERE lesson_id = ?`,
      [targetId]
    );
  } else {
    const phaseId = Number(targetId);
    const phase = LEARNING_PHASES.find((p) => p.id === phaseId);
    if (phase) {
      candidateRows = rawDb.getAllSync<any>(
        `SELECT w.* FROM words w INNER JOIN lessons l ON l.id = w.lesson_id WHERE l.order_index >= ? AND l.order_index <= ?`,
        [phase.minOrder, phase.maxOrder]
      );
    }
  }

  const pool = candidateRows.map(mapRawWord);
  const freshWord =
    shuffle(pool).find((w) => !usedWordIds.has(w.id)) ??
    shuffle(pool).find((w) => w.id !== current.word.id) ??
    current.word;

  const replacementType: ExamQuestionType =
    current.type === "dialogue_listen" ? "audio_only" : current.type;

  return buildQuestionForWord(
    freshWord,
    replacementType,
    pool.length > 3 ? pool : [freshWord, current.word],
    new Set<string>(),
    Date.now()
  );
}

/**
 * Conjunctieve beoordeling:
 * Geslaagd bij >= 80% totaalscore EN >= 60% op elke getoetste pijler
 * (Serto lezen, Luisteren, Productie).
 */
export function evaluateExam(
  questions: ExamQuestion[],
  answers: ExamAnswer[]
): ExamEvaluation {
  const answerByQ = new Map<string, ExamAnswer>();
  for (const a of answers) {
    answerByQ.set(a.questionId, a);
  }

  const pillars: ExamPillar[] = ["serto_reading", "listening", "production"];
  const pillarTotals: Record<ExamPillar, { correct: number; total: number }> = {
    serto_reading: { correct: 0, total: 0 },
    listening: { correct: 0, total: 0 },
    production: { correct: 0, total: 0 },
  };

  let totalCorrect = 0;
  const missedWordSet = new Set<string>();
  const missedQuestions: ExamQuestion[] = [];

  for (const q of questions) {
    const ans = answerByQ.get(q.id);
    const ok = Boolean(ans?.isCorrect);
    pillarTotals[q.pillar].total += 1;
    if (ok) {
      totalCorrect += 1;
      pillarTotals[q.pillar].correct += 1;
    } else {
      missedQuestions.push(q);
      if (q.type !== "dialogue_listen") {
        missedWordSet.add(q.word.id);
      }
    }
  }

  const totalQuestions = questions.length;
  const totalPct =
    totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;

  const pillarScores: PillarScore[] = pillars.map((p) => {
    const { correct, total } = pillarTotals[p];
    const pct = total > 0 ? Math.round((correct / total) * 100) : 100;
    return {
      pillar: p,
      label: PILLAR_LABELS[p],
      correct,
      total,
      pct,
      passed: total === 0 || pct >= 60,
    };
  });

  const allPillarsPassed = pillarScores.every((p) => p.passed);
  const passed = totalPct >= 80 && allPillarsPassed;

  return {
    totalCorrect,
    totalQuestions,
    totalPct,
    passed,
    pillarScores,
    missedWordIds: Array.from(missedWordSet),
    missedQuestions,
  };
}
