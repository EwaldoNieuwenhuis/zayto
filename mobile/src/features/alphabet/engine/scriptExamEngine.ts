import { AlphabetLetterItem, AlphabetVowelItem } from "../../../core/db/repositories";
import { SkillPillar } from "../../../db/schema";
import {
  AlphabetQuizQuestion,
  buildAudioToSertoQuestion,
  buildJoiningToLetterQuestion,
  buildLatinToSertoQuestion,
  buildSertoToLatinQuestion,
  buildVowelToSoundQuestion,
} from "./alphabetQuiz";

export type ScriptExamPillar = "base_letters" | "joining_forms" | "variants" | "vowels";
export type ScriptExamMode = "phase" | "placement";

export const SCRIPT_PHASE_EXAM_KEY = "phase_script";
export const SCRIPT_PHASE_EXAM_QUESTIONS = 20;
export const SCRIPT_PLACEMENT_EXAM_QUESTIONS = 24;
export const SCRIPT_PHASE_EXAM_TIME_LIMIT_SEC = 300;
export const SCRIPT_PLACEMENT_EXAM_TIME_LIMIT_SEC = 360;
export const SCRIPT_EXAM_TOTAL_PASS_PCT = 80;
export const SCRIPT_EXAM_PILLAR_PASS_PCT = 60;
export const SCRIPT_PLACEMENT_PILLAR_PASS_PCT = 67;

export const SCRIPT_VARIANT_ORDERS = new Set([3, 5, 6, 8, 12, 17, 24, 29, 31]);

export const SCRIPT_PILLAR_LABELS_NL: Record<ScriptExamPillar, string> = {
  base_letters: "Basisletters",
  joining_forms: "Verbindingsvormen",
  variants: "Klankvarianten",
  vowels: "Klinkers & lezen",
};

export interface ScriptExamQuestion extends AlphabetQuizQuestion {
  pillar: ScriptExamPillar;
  itemId: string;
  itemType: "letter" | "vowel";
  skillPillar: SkillPillar;
}

export interface ScriptExamAnswer {
  questionId: string;
  itemId: string;
  itemType: "letter" | "vowel";
  pillar: ScriptExamPillar;
  skillPillar: SkillPillar;
  isCorrect: boolean;
  responseTimeMs: number;
  timedOut?: boolean;
}

export interface ScriptExamPillarScore {
  pillar: ScriptExamPillar;
  label: string;
  correct: number;
  total: number;
  pct: number;
  passed: boolean;
}

export interface ScriptExamEvaluation {
  totalCorrect: number;
  totalQuestions: number;
  totalPct: number;
  passed: boolean;
  pillarScores: ScriptExamPillarScore[];
  missedItemIds: string[];
  creditedLessonIds: string[];
}

export interface GeneratedScriptExam {
  examKey: string;
  mode: ScriptExamMode;
  titleNl: string;
  timeLimitSec: number;
  questions: ScriptExamQuestion[];
}

export interface VocalizedSyllableItem {
  id: string;
  serto: string;
  latin: string;
  hintNl: string;
}

/**
 * Short, transparent vocalized Surayt syllables using core letters + Zow'e vowels
 * to bridge isolated sign recognition toward real word decoding.
 */
export const VOCALIZED_SYLLABLES: VocalizedSyllableItem[] = [
  { id: "syl_bab", serto: "ܒܰܒ", latin: "bab", hintNl: "Beṯ + Ftoḥo (a) + Beṯ" },
  { id: "syl_dor", serto: "ܕܳܪ", latin: "dor", hintNl: "Dolaḏ + Zqofo (o) + Riš" },
  { id: "syl_men", serto: "ܡܶܢ", latin: "men", hintNl: "Mim + Rboṣo (e) + Nun" },
  { id: "syl_yad", serto: "ܝܰܕ", latin: "yad", hintNl: "Yuḏ + Ftoḥo (a) + Dolaḏ" },
  { id: "syl_rom", serto: "ܪܳܡ", latin: "rom", hintNl: "Riš + Zqofo (o) + Mim" },
  { id: "syl_shem", serto: "ܫܶܡ", latin: "šem", hintNl: "Šin + Rboṣo (e) + Mim" },
  { id: "syl_tob", serto: "ܛܳܒ", latin: "ṭob", hintNl: "Ṭeṯ + Zqofo (o) + Beṯ" },
  { id: "syl_kol", serto: "ܟܳܠ", latin: "kol", hintNl: "Kof + Zqofo (o) + Lomaḏ" },
];

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildSyllableReadingQuestion(
  target: VocalizedSyllableItem,
  rng: () => number,
  idx: number,
  fallbackVowelId: string
): ScriptExamQuestion {
  const distractors = shuffleWithRng(
    VOCALIZED_SYLLABLES.filter((s) => s.id !== target.id),
    rng
  ).slice(0, 3);

  const options = shuffleWithRng(
    [target, ...distractors].map((s) => ({
      id: s.id,
      label: s.latin,
      isSerto: false,
    })),
    rng
  );

  return {
    id: `se_syl_${idx}_${target.id}`,
    type: "vowel_to_sound",
    promptTitleNl: "Hoe lees je deze lettergreep?",
    promptSerto: target.serto,
    promptSubtitleNl: "Lees van rechts naar links met klinkertekens",
    options,
    correctOptionId: target.id,
    explanationNl: `${target.serto} lees je als "${target.latin}" (${target.hintNl}).`,
    pillar: "vowels",
    itemId: fallbackVowelId,
    itemType: "vowel",
    skillPillar: "serto_reading",
  };
}

function wrapLetterQuestion(
  base: AlphabetQuizQuestion | null,
  letter: AlphabetLetterItem,
  pillar: ScriptExamPillar,
  skillPillar: SkillPillar
): ScriptExamQuestion | null {
  if (!base) return null;
  return {
    ...base,
    pillar,
    itemId: letter.id,
    itemType: "letter",
    skillPillar,
  };
}

function buildPillarQuestions(
  pillar: ScriptExamPillar,
  count: number,
  letters: readonly AlphabetLetterItem[],
  vowels: readonly AlphabetVowelItem[],
  options: { silentMode?: boolean; rng: () => number; startIdx: number }
): ScriptExamQuestion[] {
  const { silentMode = false, rng, startIdx } = options;
  const result: ScriptExamQuestion[] = [];

  const baseLetters = letters.filter((l) => !SCRIPT_VARIANT_ORDERS.has(l.orderSyriac));
  const variantLetters = letters.filter((l) => SCRIPT_VARIANT_ORDERS.has(l.orderSyriac));
  const joiningLetters = letters.filter(
    (l) =>
      Boolean(l.sertoMedial || l.sertoFinal) && (l.sertoMedial || l.sertoFinal) !== l.sertoIsolated
  );
  const suraytVowels = vowels.filter(
    (v) => v.system === "surayt" && Boolean(v.symbolSerto && v.latinValue)
  );
  const vowelPool =
    suraytVowels.length >= 4
      ? suraytVowels
      : vowels.filter((v) => Boolean(v.symbolSerto && v.latinValue));

  if (pillar === "base_letters") {
    const pool = shuffleWithRng(baseLetters.length >= 4 ? baseLetters : letters, rng);
    for (let i = 0; i < count && pool.length > 0; i++) {
      const target = pool[i % pool.length];
      const qIdx = startIdx + result.length;
      let wrapped: ScriptExamQuestion | null = null;
      if (!silentMode && i % 3 === 0 && target.audioKind === "letter_name" && target.audioUrl) {
        wrapped = wrapLetterQuestion(
          buildAudioToSertoQuestion(target, letters, rng, qIdx),
          target,
          "base_letters",
          "listening"
        );
      } else if (i % 3 === 1) {
        wrapped = wrapLetterQuestion(
          buildLatinToSertoQuestion(target, letters, rng, qIdx),
          target,
          "base_letters",
          "serto_reading"
        );
      }
      if (!wrapped) {
        wrapped = wrapLetterQuestion(
          buildSertoToLatinQuestion(target, letters, rng, qIdx),
          target,
          "base_letters",
          "serto_reading"
        );
      }
      if (wrapped) result.push(wrapped);
    }
    return result;
  }

  if (pillar === "joining_forms") {
    const pool = shuffleWithRng(joiningLetters.length >= 4 ? joiningLetters : letters, rng);
    for (let i = 0; i < count && pool.length > 0; i++) {
      const target = pool[i % pool.length];
      const qIdx = startIdx + result.length;
      const wrapped =
        wrapLetterQuestion(
          buildJoiningToLetterQuestion(target, letters, rng, qIdx),
          target,
          "joining_forms",
          "grammar_roots"
        ) ??
        wrapLetterQuestion(
          buildSertoToLatinQuestion(target, letters, rng, qIdx),
          target,
          "joining_forms",
          "serto_reading"
        );
      if (wrapped) result.push(wrapped);
    }
    return result;
  }

  if (pillar === "variants") {
    const pool = shuffleWithRng(variantLetters.length >= 4 ? variantLetters : letters, rng);
    for (let i = 0; i < count && pool.length > 0; i++) {
      const target = pool[i % pool.length];
      const qIdx = startIdx + result.length;
      const baseQ =
        i % 2 === 0
          ? buildSertoToLatinQuestion(target, letters, rng, qIdx)
          : buildLatinToSertoQuestion(target, letters, rng, qIdx);
      const wrapped = wrapLetterQuestion(baseQ, target, "variants", "serto_reading");
      if (wrapped) result.push(wrapped);
    }
    return result;
  }

  // pillar === "vowels" (mix of Zow'e vowel signs + vocalized syllable decoding)
  const shuffledVowels = shuffleWithRng(vowelPool, rng);
  const shuffledSyllables = shuffleWithRng(VOCALIZED_SYLLABLES, rng);
  const syllableTargetCount = Math.min(2, Math.max(1, Math.floor(count / 3)));
  const vowelTargetCount = Math.max(0, count - syllableTargetCount);

  for (let i = 0; i < vowelTargetCount && shuffledVowels.length > 0; i++) {
    const v = shuffledVowels[i % shuffledVowels.length];
    const baseQ = buildVowelToSoundQuestion(v, vowelPool, rng, startIdx + result.length);
    if (baseQ) {
      result.push({
        ...baseQ,
        pillar: "vowels",
        itemId: v.id,
        itemType: "vowel",
        skillPillar: "serto_reading",
      });
    }
  }

  const fallbackVowelId = shuffledVowels[0]?.id ?? "vowel_ftoho";
  for (let i = 0; i < syllableTargetCount && i < shuffledSyllables.length; i++) {
    result.push(
      buildSyllableReadingQuestion(
        shuffledSyllables[i],
        rng,
        startIdx + result.length,
        fallbackVowelId
      )
    );
  }

  return result;
}

export function generateScriptPhaseExam(
  letters: readonly AlphabetLetterItem[],
  vowels: readonly AlphabetVowelItem[],
  options: { silentMode?: boolean; rng?: () => number } = {}
): GeneratedScriptExam {
  const rng = options.rng ?? Math.random;
  const pillars: ScriptExamPillar[] = ["base_letters", "joining_forms", "variants", "vowels"];
  const perPillar = Math.floor(SCRIPT_PHASE_EXAM_QUESTIONS / pillars.length);

  const combined: ScriptExamQuestion[] = [];
  for (const pillar of pillars) {
    combined.push(
      ...buildPillarQuestions(pillar, perPillar, letters, vowels, {
        silentMode: options.silentMode,
        rng,
        startIdx: combined.length,
      })
    );
  }

  return {
    examKey: SCRIPT_PHASE_EXAM_KEY,
    mode: "phase",
    titleNl: "Fasetoets 1: Het Schrift",
    timeLimitSec: SCRIPT_PHASE_EXAM_TIME_LIMIT_SEC,
    questions: shuffleWithRng(combined, rng),
  };
}

export function generateScriptPlacementExam(
  letters: readonly AlphabetLetterItem[],
  vowels: readonly AlphabetVowelItem[],
  options: { silentMode?: boolean; rng?: () => number } = {}
): GeneratedScriptExam {
  const rng = options.rng ?? Math.random;
  const pillars: ScriptExamPillar[] = ["base_letters", "joining_forms", "variants", "vowels"];
  const perPillar = Math.floor(SCRIPT_PLACEMENT_EXAM_QUESTIONS / pillars.length);

  const combined: ScriptExamQuestion[] = [];
  for (const pillar of pillars) {
    combined.push(
      ...buildPillarQuestions(pillar, perPillar, letters, vowels, {
        silentMode: options.silentMode,
        rng,
        startIdx: combined.length,
      })
    );
  }

  return {
    examKey: "placement_script",
    mode: "placement",
    titleNl: "Diagnostische Plaatsingstoets",
    timeLimitSec: SCRIPT_PLACEMENT_EXAM_TIME_LIMIT_SEC,
    questions: shuffleWithRng(combined, rng),
  };
}

export function buildScriptReplacementQuestion(
  currentQ: ScriptExamQuestion,
  existingQuestions: readonly ScriptExamQuestion[],
  letters: readonly AlphabetLetterItem[],
  vowels: readonly AlphabetVowelItem[],
  options: { silentMode?: boolean; rng?: () => number } = {}
): ScriptExamQuestion {
  const rng = options.rng ?? Math.random;
  const usedIds = new Set(existingQuestions.map((q) => q.itemId));
  const candidates = buildPillarQuestions(currentQ.pillar, 6, letters, vowels, {
    silentMode: options.silentMode,
    rng,
    startIdx: existingQuestions.length + Math.floor(rng() * 1000),
  });
  const fresh = candidates.find((c) => c.itemId !== currentQ.itemId && !usedIds.has(c.itemId));
  return fresh ?? candidates[0] ?? currentQ;
}

/**
 * Conjunctive evaluation for Fasetoets 1 (phase) and Diagnostische Plaatsingstoets (placement).
 * - Phase exam: total >= 80% AND every tested pillar >= 60%.
 * - Placement exam: total >= 80% AND every tested pillar >= 67% (4/6); also returns
 *   individually credited script lesson IDs for passed blocks so partial mastery is respected.
 */
export function evaluateScriptExam(
  questions: readonly ScriptExamQuestion[],
  answers: readonly ScriptExamAnswer[],
  mode: ScriptExamMode = "phase"
): ScriptExamEvaluation {
  const answerByQ = new Map<string, ScriptExamAnswer>();
  for (const a of answers) {
    answerByQ.set(a.questionId, a);
  }

  const pillars: ScriptExamPillar[] = ["base_letters", "joining_forms", "variants", "vowels"];
  const pillarTotals: Record<ScriptExamPillar, { correct: number; total: number }> = {
    base_letters: { correct: 0, total: 0 },
    joining_forms: { correct: 0, total: 0 },
    variants: { correct: 0, total: 0 },
    vowels: { correct: 0, total: 0 },
  };

  let totalCorrect = 0;
  const missedSet = new Set<string>();

  for (const q of questions) {
    const ans = answerByQ.get(q.id);
    const ok = Boolean(ans?.isCorrect);
    pillarTotals[q.pillar].total += 1;
    if (ok) {
      totalCorrect += 1;
      pillarTotals[q.pillar].correct += 1;
    } else if (q.itemId) {
      missedSet.add(q.itemId);
    }
  }

  const totalQuestions = questions.length;
  const totalPct = totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;
  const pillarThreshold =
    mode === "placement" ? SCRIPT_PLACEMENT_PILLAR_PASS_PCT : SCRIPT_EXAM_PILLAR_PASS_PCT;

  const pillarScores: ScriptExamPillarScore[] = pillars.map((p) => {
    const { correct, total } = pillarTotals[p];
    const pct = total > 0 ? Math.round((correct / total) * 100) : 100;
    return {
      pillar: p,
      label: SCRIPT_PILLAR_LABELS_NL[p],
      correct,
      total,
      pct,
      passed: total === 0 || pct >= pillarThreshold,
    };
  });

  const passed = totalPct >= SCRIPT_EXAM_TOTAL_PASS_PCT && pillarScores.every((p) => p.passed);

  const scoreByPillar = new Map(pillarScores.map((ps) => [ps.pillar, ps]));
  const creditedLessonIds: string[] = [];
  if (scoreByPillar.get("base_letters")?.passed) {
    creditedLessonIds.push("script_01_letters_a", "script_02_letters_b", "script_03_letters_c");
  }
  if (scoreByPillar.get("joining_forms")?.passed && scoreByPillar.get("variants")?.passed) {
    creditedLessonIds.push("script_04_forms_begadkefat");
  }
  if (scoreByPillar.get("vowels")?.passed) {
    creditedLessonIds.push("script_05_vowels_zowe");
  }

  return {
    totalCorrect,
    totalQuestions,
    totalPct,
    passed,
    pillarScores,
    missedItemIds: Array.from(missedSet),
    creditedLessonIds,
  };
}
