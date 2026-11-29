import {
  AlphabetLetterItem,
  AlphabetVowelItem,
  ScriptLessonProgressEntry,
} from "../../../core/db/repositories";
import {
  AlphabetQuizQuestion,
  buildAudioToSertoQuestion,
  buildJoiningToLetterQuestion,
  buildLatinToSertoQuestion,
  buildSertoToLatinQuestion,
  buildVowelToSoundQuestion,
  formatVowelCarrierSerto,
} from "./alphabetQuiz";

export type ScriptLessonId =
  | "script_01_letters_a"
  | "script_02_letters_b"
  | "script_03_letters_c"
  | "script_04_forms_begadkefat"
  | "script_05_vowels_zowe";

export interface ScriptLessonDefinition {
  id: ScriptLessonId;
  order: number;
  titleNl: string;
  subtitleNl: string;
  sertoPreview: string;
  targetOrderSyriac: number[];
  cumulativeOrderSyriac: number[];
  mode: "base_letters" | "forms_and_variants" | "vowels";
}

export const SCRIPT_PASS_THRESHOLD_PCT = 80;

/**
 * Five progressive, bite-sized script lessons placed before Part 1 vocabulary chapters:
 * 1-3 teach all 22 classical Syriac letters in chunks of 7-8,
 * 4 teaches joining forms + the 9 Begadkefat/extended Surayt variants,
 * 5 teaches the 7 Surayt Zow'e vowels rendered on a visible Beṯ carrier.
 */
export const SCRIPT_LESSONS: ScriptLessonDefinition[] = [
  {
    id: "script_01_letters_a",
    order: 1,
    titleNl: "Letters: Olaf – Zay",
    subtitleNl: "7 basisletters · intro & oefening",
    sertoPreview: "ܐ ܒ ܓ ܕ ܗ ܘ ܙ",
    targetOrderSyriac: [1, 2, 4, 7, 9, 10, 11],
    cumulativeOrderSyriac: [],
    mode: "base_letters",
  },
  {
    id: "script_02_letters_b",
    order: 2,
    titleNl: "Letters: Ḥeṯ – Semkaṯ",
    subtitleNl: "8 basisletters · + herhaling",
    sertoPreview: "ܚ ܛ ܝ ܟ ܠ ܡ ܢ ܣ",
    targetOrderSyriac: [13, 14, 15, 16, 18, 19, 20, 21],
    cumulativeOrderSyriac: [1, 2, 4, 7, 9, 10, 11],
    mode: "base_letters",
  },
  {
    id: "script_03_letters_c",
    order: 3,
    titleNl: "Letters: Ce – Taw",
    subtitleNl: "7 basisletters · + herhaling",
    sertoPreview: "ܥ ܦ ܨ ܩ ܪ ܫ ܬ",
    targetOrderSyriac: [22, 23, 25, 26, 27, 28, 30],
    cumulativeOrderSyriac: [1, 2, 4, 7, 9, 10, 11, 13, 14, 15, 16, 18, 19, 20, 21],
    mode: "base_letters",
  },
  {
    id: "script_04_forms_begadkefat",
    order: 4,
    titleNl: "Vormen & Begadkefat",
    subtitleNl: "Verbinden & 9 klankvarianten",
    sertoPreview: "ܒ݂ ܓܼ ܔ ܕ݂ ܙ̰ ܟܼ ܦ݁ ܫ̰ ܬܼ",
    targetOrderSyriac: [3, 5, 6, 8, 12, 17, 24, 29, 31],
    cumulativeOrderSyriac: [2, 4, 7, 16, 23, 30],
    mode: "forms_and_variants",
  },
  {
    id: "script_05_vowels_zowe",
    order: 5,
    titleNl: "Klinkers (Zow'e)",
    subtitleNl: "7 Surayt-klinkers op dragerletter",
    sertoPreview: "ܒܰ ܒܳ ܒܶ ܒܷ ܒܝ ܒܘ",
    targetOrderSyriac: [],
    cumulativeOrderSyriac: [],
    mode: "vowels",
  },
];

export interface ScriptIntroCard {
  id: string;
  badgeNl: string;
  sertoMain: string;
  titleNl: string;
  soundLabel: string;
  noteNl: string;
  joiningRuleNl?: string;
  joiningType?: "dual" | "right_only";
  forms?: {
    isolated: string;
    initial: string;
    medial: string;
    final: string;
  };
  exampleWord?: {
    serto: string;
    latin: string;
    translationNl: string;
    audioUrl: string | null;
    audioAltUrl: string | null;
  };
  audioUrl: string | null;
  audioAltUrl: string | null;
  audioLabelNl?: string;
}

export interface ScriptLessonDeck {
  lesson: ScriptLessonDefinition;
  introCards: ScriptIntroCard[];
  questions: AlphabetQuizQuestion[];
}

export type ScriptLessonVisualState = "completed" | "active" | "in_progress" | "upcoming";

export interface ScriptLessonStatusItem {
  lesson: ScriptLessonDefinition;
  state: ScriptLessonVisualState;
  bestScore: number | null;
}

export interface ScriptPhaseSummary {
  lessons: ScriptLessonStatusItem[];
  completedCount: number;
  totalCount: number;
  isCompleted: boolean;
  isSkipped: boolean;
  activeLesson: ScriptLessonDefinition | null;
}

export function getScriptLessonById(id: string): ScriptLessonDefinition | null {
  return SCRIPT_LESSONS.find((l) => l.id === id) ?? null;
}

export function getNextScriptLesson(currentId: string): ScriptLessonDefinition | null {
  const idx = SCRIPT_LESSONS.findIndex((l) => l.id === currentId);
  if (idx < 0 || idx + 1 >= SCRIPT_LESSONS.length) return null;
  return SCRIPT_LESSONS[idx + 1];
}

export function resolveScriptPhaseSummary(
  progressMap: Record<string, ScriptLessonProgressEntry>,
  isSkipped: boolean
): ScriptPhaseSummary {
  let completedCount = 0;
  let activeLesson: ScriptLessonDefinition | null = null;

  const items: ScriptLessonStatusItem[] = SCRIPT_LESSONS.map((lesson) => {
    const entry = progressMap[lesson.id];
    const isPassed =
      entry?.status === "completed" ||
      (typeof entry?.bestScore === "number" && entry.bestScore >= SCRIPT_PASS_THRESHOLD_PCT);

    if (isPassed) {
      completedCount += 1;
      return {
        lesson,
        state: "completed",
        bestScore: entry?.bestScore ?? 100,
      };
    }

    if (!activeLesson) {
      activeLesson = lesson;
      return {
        lesson,
        state: "active",
        bestScore: entry?.bestScore ?? null,
      };
    }

    return {
      lesson,
      state: entry ? "in_progress" : "upcoming",
      bestScore: entry?.bestScore ?? null,
    };
  });

  return {
    lessons: items,
    completedCount,
    totalCount: SCRIPT_LESSONS.length,
    isCompleted: completedCount === SCRIPT_LESSONS.length,
    isSkipped,
    activeLesson,
  };
}

function pickExampleForLetter(letter: AlphabetLetterItem): ScriptIntroCard["exampleWord"] {
  const candidate =
    letter.begadkefatExamples.find((ex) => Boolean(ex.audioUrl)) ??
    letter.examples.find((ex) => Boolean(ex.audioUrl)) ??
    letter.begadkefatExamples[0] ??
    letter.examples[0];
  if (!candidate) return undefined;
  return {
    serto: candidate.suraytSerto,
    latin: candidate.suraytLat,
    translationNl: candidate.translationNl,
    audioUrl: candidate.audioUrl,
    audioAltUrl: candidate.audioAltUrl,
  };
}

function buildLetterIntroCard(letter: AlphabetLetterItem, isVariant: boolean): ScriptIntroCard {
  const isRightOnly = letter.joiningType === "right_only";
  const hasLetterNameAudio = Boolean(letter.audioUrl && letter.audioKind === "letter_name");
  return {
    id: `intro_${letter.id}`,
    badgeNl: isVariant
      ? letter.isBegadkefat
        ? "Begadkefat-variant"
        : "Uitgebreide Surayt-letter"
      : `Basisletter #${letter.orderSyriac}`,
    sertoMain: letter.sertoIsolated,
    titleNl: letter.nameLat,
    soundLabel: `${letter.latinUpper} · ${letter.latinChar}  (${letter.phoneticValue})`,
    noteNl:
      letter.pronunciationNoteNl ||
      `${letter.nameLat} wordt in het Latijns schrift geschreven als "${letter.latinChar}".`,
    joiningRuleNl: isRightOnly
      ? "Alleen rechts verbindend (geen verbinding naar links)"
      : "Tweezijdig verbindend (verbindt naar rechts en links)",
    joiningType: letter.joiningType,
    forms: {
      isolated: letter.sertoIsolated,
      initial: letter.sertoInitial || letter.sertoIsolated,
      medial: letter.sertoMedial || letter.sertoFinal || letter.sertoIsolated,
      final: letter.sertoFinal || letter.sertoIsolated,
    },
    exampleWord: pickExampleForLetter(letter),
    audioUrl: hasLetterNameAudio ? letter.audioUrl : null,
    audioAltUrl: hasLetterNameAudio ? letter.audioAltUrl : null,
    audioLabelNl: hasLetterNameAudio ? "Beluister letternaam" : undefined,
  };
}

function buildVowelIntroCard(vowel: AlphabetVowelItem, index: number): ScriptIntroCard {
  const firstExample = vowel.examples.find((ex) => Boolean(ex.audioUrl)) ?? vowel.examples[0];
  return {
    id: `intro_${vowel.id}`,
    badgeNl: `Klinker ${index + 1}`,
    sertoMain: formatVowelCarrierSerto(vowel.symbolSerto),
    titleNl: vowel.nameLat,
    soundLabel: vowel.latinValue,
    noteNl:
      vowel.explanationNl ||
      `${vowel.nameLat} staat ${vowel.position === "below" ? "onder" : vowel.position === "above" ? "boven" : "naast"} de medeklinker.`,
    exampleWord: firstExample
      ? {
          serto: firstExample.suraytSerto,
          latin: firstExample.suraytLat,
          translationNl: firstExample.translationNl,
          audioUrl: firstExample.audioUrl,
          audioAltUrl: firstExample.audioAltUrl,
        }
      : undefined,
    audioUrl: vowel.audioUrl,
    audioAltUrl: vowel.audioAltUrl,
    audioLabelNl: vowel.audioUrl ? "Beluister voorbeeld" : undefined,
  };
}

function pickUnique<T>(items: readonly T[], count: number, rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

/**
 * Builds the teach-first introduction deck and focused practice quiz for one script lesson.
 */
export function buildScriptLessonDeck(
  lessonId: string,
  allLetters: readonly AlphabetLetterItem[],
  allVowels: readonly AlphabetVowelItem[],
  options: { silentMode?: boolean; rng?: () => number } = {}
): ScriptLessonDeck | null {
  const lesson = getScriptLessonById(lessonId);
  if (!lesson) return null;

  const { silentMode = false, rng = Math.random } = options;

  if (lesson.mode === "vowels") {
    const suraytVowels = allVowels.filter(
      (v) => v.system === "surayt" && Boolean(v.symbolSerto && v.latinValue)
    );
    const vowelPool =
      suraytVowels.length >= 4
        ? suraytVowels
        : allVowels.filter((v) => Boolean(v.symbolSerto && v.latinValue));

    const introCards = vowelPool.map((v, i) => buildVowelIntroCard(v, i));
    const questions: AlphabetQuizQuestion[] = [];
    const ordered = pickUnique(vowelPool, vowelPool.length, rng);

    for (const v of ordered) {
      const q = buildVowelToSoundQuestion(v, vowelPool, rng, questions.length);
      if (q) questions.push(q);
    }
    // Add 3 extra reinforcement questions so the round has ~10 questions
    for (const v of pickUnique(vowelPool, 3, rng)) {
      const q = buildVowelToSoundQuestion(v, vowelPool, rng, questions.length);
      if (q) questions.push(q);
    }

    return { lesson, introCards, questions };
  }

  const targetSet = new Set(lesson.targetOrderSyriac);
  const cumulativeSet = new Set(lesson.cumulativeOrderSyriac);

  const targetLetters = allLetters.filter((l) => targetSet.has(l.orderSyriac));
  const cumulativeLetters = allLetters.filter((l) => cumulativeSet.has(l.orderSyriac));
  const isVariantLesson = lesson.mode === "forms_and_variants";

  const introCards = targetLetters.map((l) => buildLetterIntroCard(l, isVariantLesson));
  const distractorPool =
    targetLetters.length + cumulativeLetters.length >= 6
      ? [...targetLetters, ...cumulativeLetters]
      : [...allLetters];

  const questions: AlphabetQuizQuestion[] = [];

  if (lesson.mode === "base_letters") {
    // Pass 1: every target letter tested once (alternating audio -> serto and serto -> latin)
    const shuffledTargets = pickUnique(targetLetters, targetLetters.length, rng);
    shuffledTargets.forEach((letter, idx) => {
      let q: AlphabetQuizQuestion | null = null;
      if (!silentMode && idx % 2 === 0 && letter.audioKind === "letter_name" && letter.audioUrl) {
        q = buildAudioToSertoQuestion(letter, distractorPool, rng, questions.length);
      } else {
        q = buildSertoToLatinQuestion(letter, distractorPool, rng, questions.length);
      }
      if (!q) {
        q = buildSertoToLatinQuestion(letter, allLetters, rng, questions.length);
      }
      if (q) questions.push(q);
    });

    // Pass 2: 3 reverse recognition questions (Latin -> Serto) on target letters
    for (const letter of pickUnique(targetLetters, 3, rng)) {
      const q = buildLatinToSertoQuestion(letter, distractorPool, rng, questions.length);
      if (q) questions.push(q);
    }

    // Pass 3: 2 cumulative review questions from earlier script lessons
    for (const prevLetter of pickUnique(cumulativeLetters, 2, rng)) {
      const q =
        !silentMode && prevLetter.audioKind === "letter_name" && prevLetter.audioUrl
          ? buildAudioToSertoQuestion(prevLetter, allLetters, rng, questions.length)
          : buildSertoToLatinQuestion(prevLetter, allLetters, rng, questions.length);
      if (q) questions.push(q);
    }
  } else {
    // forms_and_variants: mix joining-form recognition on classical letters + sound recognition on variants
    const joiningCandidates = allLetters.filter(
      (l) =>
        Boolean(l.sertoMedial || l.sertoFinal) &&
        (l.sertoMedial || l.sertoFinal) !== l.sertoIsolated
    );

    for (const variant of pickUnique(targetLetters, Math.min(6, targetLetters.length), rng)) {
      const q = buildSertoToLatinQuestion(variant, allLetters, rng, questions.length);
      if (q) questions.push(q);
    }
    for (const joinLetter of pickUnique(joiningCandidates, 4, rng)) {
      const q = buildJoiningToLetterQuestion(joinLetter, allLetters, rng, questions.length);
      if (q) questions.push(q);
    }
    for (const variant of pickUnique(targetLetters, 2, rng)) {
      const q = buildLatinToSertoQuestion(variant, allLetters, rng, questions.length);
      if (q) questions.push(q);
    }
  }

  return {
    lesson,
    introCards,
    questions: pickUnique(questions, questions.length, rng),
  };
}
