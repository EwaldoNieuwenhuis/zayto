import {
  lessonRepository,
  wordRepository,
} from "../core/db/repositories";
import { shuffle } from "../core/utils/arrayUtils";
import { ExamType, SentenceRow, WordRow } from "../db/schema";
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

  for (const d of distractors) usedOptionWordIds.add(d.id);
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

export function generateChapterExam(
  lessonId: string,
  attemptNumber = 0
): GeneratedExam | null {
  const lesson = lessonRepository.getById(lessonId);
  if (!lesson) return null;

  const chapterWords = lessonRepository.getWordsOrderedByWeakness([lessonId]);
  if (!chapterWords.length) return null;

  const spiralWords =
    lesson.orderIndex > 1
      ? wordRepository.getSpiralReviewWords(lesson.orderIndex, 3)
      : [];

  const extraPool = wordRepository.getExtraPoolByCefr(
    lessonId,
    lesson.cefrLevel,
    40
  );
  const distractorPool = [...chapterWords, ...extraPool];

  const selected: WordRow[] = [];
  const selectedIds = new Set<string>();
  const addUnique = (w: WordRow) => {
    if (!selectedIds.has(w.id)) {
      selectedIds.add(w.id);
      selected.push(w);
    }
  };

  const weakCount = Math.min(6, Math.ceil(chapterWords.length * 0.5));
  for (const w of chapterWords.slice(0, weakCount)) addUnique(w);
  for (const sw of spiralWords.slice(0, 2)) {
    if (selected.length < 12) addUnique(sw);
  }
  for (const w of shuffle(chapterWords.slice(weakCount))) {
    if (selected.length >= 12) break;
    addUnique(w);
  }
  if (selected.length < 12) {
    for (const w of shuffle(distractorPool)) {
      if (selected.length >= 12) break;
      addUnique(w);
    }
  }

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

  const shift = (attemptNumber * 3) % baseModalities.length;
  const rotatedModalities = [
    ...baseModalities.slice(shift),
    ...baseModalities.slice(0, shift),
  ];

  const usedOptionWordIds = new Set<string>();
  const questions = shuffle(selected.slice(0, 12)).map((word, idx) =>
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
    title: `Hoofdstuktoets · Les ${lesson.orderIndex}`,
    subtitle: lesson.titleNl,
    timeLimitSec: 240,
    targetLessonId: lessonId,
    questions,
  };
}

export function generatePhaseExam(
  phaseId: number,
  attemptNumber = 0
): GeneratedExam | null {
  const phase = LEARNING_PHASES.find((p) => p.id === phaseId);
  if (!phase) return null;

  const phaseLessons = lessonRepository.getByPhaseRange(
    phase.minOrder,
    phase.maxOrder
  );
  if (!phaseLessons.length) return null;

  const lessonIds = phaseLessons.map((l) => l.id);
  const phaseWords = lessonRepository.getWordsOrderedByWeakness(lessonIds);
  if (!phaseWords.length) return null;

  const selected: WordRow[] = [];
  const selectedIds = new Set<string>();
  const addUnique = (w: WordRow) => {
    if (!selectedIds.has(w.id)) {
      selectedIds.add(w.id);
      selected.push(w);
    }
  };

  for (const w of phaseWords.slice(0, 8)) addUnique(w);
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

  const phaseSentences = lessonRepository.getDialogueSentencesForLessons(
    lessonIds,
    30
  );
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

export function buildReplacementQuestion(
  current: ExamQuestion,
  existingQuestions: ExamQuestion[],
  examType: ExamType,
  targetId: string
): ExamQuestion {
  const usedWordIds = new Set(existingQuestions.map((q) => q.word.id));

  let pool: WordRow[] = [];
  if (examType === "chapter") {
    pool = wordRepository.getForLesson(targetId);
  } else {
    const phaseId = Number(targetId);
    const phase = LEARNING_PHASES.find((p) => p.id === phaseId);
    if (phase) {
      const phaseLessons = lessonRepository.getByPhaseRange(
        phase.minOrder,
        phase.maxOrder
      );
      pool = lessonRepository.getWordsOrderedByWeakness(
        phaseLessons.map((l) => l.id)
      );
    }
  }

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

export { evaluateExam } from "../features/exam/engine/examEvaluator";
