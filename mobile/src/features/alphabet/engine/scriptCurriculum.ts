import {
  AlphabetLetterItem,
  AlphabetVowelItem,
  ExamResultRow,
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
import {
  buildSyllableReadingQuestion,
  SCRIPT_PHASE_EXAM_KEY,
  VOCALIZED_SYLLABLES,
} from "./scriptExamEngine";

export type ScriptLessonId =
  | "script_01_letters_a"
  | "script_02_letters_b"
  | "script_03_letters_c"
  | "script_04_forms_begadkefat"
  | "script_05_vowels_zowe";

export interface ScriptPreviewPair {
  serto: string;
  sound: string;
}

export interface ScriptLessonDefinition {
  id: ScriptLessonId;
  order: number;
  cefrLevel: "Pre-A1";
  titleNl: string;
  dashboardTitleNl: string;
  subtitleNl: string;
  roundMetaNl: string;
  shortActivityNl: string;
  learningOutcomeNl: string;
  estimatedMinutes: number;
  sertoPreview: string;
  previewPairs: ScriptPreviewPair[];
  previewTotalCount: number;
  targetOrderSyriac: number[];
  cumulativeOrderSyriac: number[];
  mode: "base_letters" | "forms_and_variants" | "vowels";
}

export const SCRIPT_PASS_THRESHOLD_PCT = 80;
export const SCRIPT_PLACEMENT_PASS_PCT = 80;

/**
 * Five progressive, bite-sized script lessons placed before Part 1 vocabulary chapters:
 * 1-3 teach all 22 classical Syriac letters in micro-loops of 2-3 letters at a time,
 * 4 teaches RTL joining forms + the 9 Begadkefat/extended Surayt variants,
 * 5 teaches the 7 Surayt Zow'e vowels rendered on a visible Beṯ carrier.
 */
export const SCRIPT_LESSONS: ScriptLessonDefinition[] = [
  {
    id: "script_01_letters_a",
    order: 1,
    cefrLevel: "Pre-A1",
    titleNl: "Letters: Olaf – Zay",
    dashboardTitleNl: "Je eerste 7 letters",
    subtitleNl: "7 basisletters, korte rondes",
    roundMetaNl: "7 basisletters in 3 rondes",
    shortActivityNl: "Luister, herken en oefen je eerste letters",
    learningOutcomeNl: "Herken en spreek de eerste 7 Serto-letters uit.",
    estimatedMinutes: 2,
    sertoPreview: "ܐ ܒ ܓ ܕ ܗ ܘ ܙ",
    previewPairs: [
      { serto: "ܐ", sound: "a" },
      { serto: "ܒ", sound: "b" },
      { serto: "ܓ", sound: "g" },
      { serto: "ܕ", sound: "d" },
    ],
    previewTotalCount: 7,
    targetOrderSyriac: [1, 2, 4, 7, 9, 10, 11],
    cumulativeOrderSyriac: [],
    mode: "base_letters",
  },
  {
    id: "script_02_letters_b",
    order: 2,
    cefrLevel: "Pre-A1",
    titleNl: "Letters: Ḥeṯ – Semkaṯ",
    dashboardTitleNl: "De volgende 8 letters",
    subtitleNl: "8 basisletters met herhaling",
    roundMetaNl: "8 basisletters in 3 rondes",
    shortActivityNl: "Leer 8 nieuwe letters met directe herhaling",
    learningOutcomeNl: "Leer de volgende 8 basisletters met directe herhaling.",
    estimatedMinutes: 3,
    sertoPreview: "ܚ ܛ ܝ ܟ ܠ ܡ ܢ ܣ",
    previewPairs: [
      { serto: "ܚ", sound: "ḥ" },
      { serto: "ܛ", sound: "ṭ" },
      { serto: "ܝ", sound: "y" },
      { serto: "ܟ", sound: "k" },
    ],
    previewTotalCount: 8,
    targetOrderSyriac: [13, 14, 15, 16, 18, 19, 20, 21],
    cumulativeOrderSyriac: [1, 2, 4, 7, 9, 10, 11],
    mode: "base_letters",
  },
  {
    id: "script_03_letters_c",
    order: 3,
    cefrLevel: "Pre-A1",
    titleNl: "Letters: Ce – Taw",
    dashboardTitleNl: "De laatste 7 letters",
    subtitleNl: "7 basisletters met herhaling",
    roundMetaNl: "7 basisletters in 3 rondes",
    shortActivityNl: "Maak het basisalfabet van 22 letters compleet",
    learningOutcomeNl: "Maak het volledige basisalfabet van 22 letters compleet.",
    estimatedMinutes: 3,
    sertoPreview: "ܥ ܦ ܨ ܩ ܪ ܫ ܬ",
    previewPairs: [
      { serto: "ܥ", sound: "c" },
      { serto: "ܦ", sound: "f" },
      { serto: "ܨ", sound: "ṣ" },
      { serto: "ܩ", sound: "q" },
    ],
    previewTotalCount: 7,
    targetOrderSyriac: [22, 23, 25, 26, 27, 28, 30],
    cumulativeOrderSyriac: [1, 2, 4, 7, 9, 10, 11, 13, 14, 15, 16, 18, 19, 20, 21],
    mode: "base_letters",
  },
  {
    id: "script_04_forms_begadkefat",
    order: 4,
    cefrLevel: "Pre-A1",
    titleNl: "Vormen & Begadkefat",
    dashboardTitleNl: "Vormen & klankvarianten",
    subtitleNl: "Verbinden & 9 klankvarianten",
    roundMetaNl: "9 varianten & vormen in 3 rondes",
    shortActivityNl: "Herken verbonden letters en 9 klankvarianten",
    learningOutcomeNl: "Begrijp verbindingsvormen van rechts naar links en 9 klankvarianten.",
    estimatedMinutes: 3,
    sertoPreview: "ܒ݂ ܓܼ ܔ ܕ݂ ܙ̰ ܟܼ ܦ݁ ܫ̰ ܬܼ",
    previewPairs: [
      { serto: "ܒ݂", sound: "v" },
      { serto: "ܓܼ", sound: "ġ" },
      { serto: "ܟܼ", sound: "x" },
      { serto: "ܦ݁", sound: "p" },
    ],
    previewTotalCount: 9,
    targetOrderSyriac: [3, 5, 6, 8, 12, 17, 24, 29, 31],
    cumulativeOrderSyriac: [2, 4, 7, 16, 23, 30],
    mode: "forms_and_variants",
  },
  {
    id: "script_05_vowels_zowe",
    order: 5,
    cefrLevel: "Pre-A1",
    titleNl: "Klinkers (Zow'e)",
    dashboardTitleNl: "Klinkers & lettergrepen",
    subtitleNl: "7 Surayt-klinkers & korte lettergrepen",
    roundMetaNl: "7 klinkers & lettergrepen in 3 rondes",
    shortActivityNl: "Lees de 7 klinkertekens op een dragerletter",
    learningOutcomeNl: "Lees de 7 Surayt-klinkertekens en begin direct met echte woorden.",
    estimatedMinutes: 2,
    sertoPreview: "ܒܰ ܒܳ ܒܶ ܒܷ ܒܝ ܒܘ",
    previewPairs: [
      { serto: "ܒܰ", sound: "a" },
      { serto: "ܒܳ", sound: "o" },
      { serto: "ܒܶ", sound: "e" },
      { serto: "ܒܝ", sound: "i" },
    ],
    previewTotalCount: 7,
    targetOrderSyriac: [],
    cumulativeOrderSyriac: [],
    mode: "vowels",
  },
];

/**
 * Concise Dutch phonetic mirrors ONLY for sounds that differ from standard Dutch spelling.
 * Plain Dutch consonants (b, d, h, w, z, k, l, m, n, s, f, p, r, t) intentionally stay null
 * to eliminate redundant visual clutter (Mayer & Moreno, 2003).
 */
export const PHONETIC_MIRROR_BY_ORDER: Partial<Record<number, string>> = {
  1: "Stille drager of open a-klank",
  3: "Zachte v zoals in 'vaas'",
  4: "Harde g zoals in 'goal'",
  5: "Zachte g zoals in 'gaan'",
  6: "Klinkt als 'dzj' in 'jeans'",
  8: "Engelse 'th' zoals in 'this'",
  12: "Klinkt als 'zj' in 'journalist'",
  13: "Diepe h-klank achter uit de keel",
  14: "Krachtige, doffe t achter in de mond",
  15: "Klinkt als 'j' in 'ja'",
  17: "Harde 'ch' zoals in 'lach'",
  22: "Gespannen keelklank (ayn)",
  25: "Krachtige, doffe s achter in de mond",
  26: "Diepe k-klank achter in de keel",
  28: "Klinkt als 'sj' in 'sjaal'",
  29: "Klinkt als 'tsj' in 'chocola'",
  31: "Engelse 'th' zoals in 'think'",
};

export interface ContrastTwinHint {
  twinSerto: string;
  twinSound: string;
  tipNl: string;
}

/**
 * Targeted visual discrimination cues ONLY for look-alike Syriac letter pairs
 * (Wiley, Wilson & Rapp, 2016).
 */
export const CONTRAST_TWIN_BY_ORDER: Partial<Record<number, ContrastTwinHint>> = {
  2: { twinSerto: "ܟ", twinSound: "k", tipNl: "Breder en vlakker dan kof" },
  7: { twinSerto: "ܪ", twinSound: "r", tipNl: "Punt onder = d; punt boven = r" },
  9: { twinSerto: "ܘ", twinSound: "w", tipNl: "Open onderaan; waw is een dichte lus" },
  10: { twinSerto: "ܗ", twinSound: "h", tipNl: "Gesloten lus; he is open onderaan" },
  13: { twinSerto: "ܝ", twinSound: "y", tipNl: "Hoger boogje dan kleine yud" },
  15: { twinSerto: "ܚ", twinSound: "ḥ", tipNl: "Klein puntig boogje; ḥeṯ is hoger" },
  16: { twinSerto: "ܒ", twinSound: "b", tipNl: "Smal en rond; beṯ is breder" },
  18: { twinSerto: "ܐ", twinSound: "a", tipNl: "Lange schuine lijn naar linksboven" },
  27: { twinSerto: "ܕ", twinSound: "d", tipNl: "Punt boven = r; punt onder = d" },
};

export interface AcrophonicNameParts {
  highlight: string;
  rest: string;
}

export interface ScriptIntroCard {
  id: string;
  sertoMain: string;
  soundDisplay: string;
  titleNl: string;
  acrophonicParts: AcrophonicNameParts | null;
  phoneticMirrorNl: string | null;
  contrastHint: ContrastTwinHint | null;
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
    highlightSerto: string | null;
    latin: string;
    translationNl: string;
    audioUrl: string | null;
    audioAltUrl: string | null;
  };
  audioUrl: string | null;
  audioAltUrl: string | null;
}

export type ScriptLessonStep =
  { kind: "intro"; card: ScriptIntroCard } | { kind: "quiz"; question: AlphabetQuizQuestion };

export interface ScriptLessonDeck {
  lesson: ScriptLessonDefinition;
  steps: ScriptLessonStep[];
  introCards: ScriptIntroCard[];
  questions: AlphabetQuizQuestion[];
  totalQuizQuestions: number;
}

export type ScriptLessonVisualState = "completed" | "active" | "in_progress" | "upcoming";

export interface ScriptLessonStatusItem {
  lesson: ScriptLessonDefinition;
  state: ScriptLessonVisualState;
  bestScore: number | null;
  isLocked: boolean;
}

export interface ScriptPhaseSummary {
  lessons: ScriptLessonStatusItem[];
  completedCount: number;
  totalCount: number;
  isCompleted: boolean;
  isSkipped: boolean;
  activeLesson: ScriptLessonDefinition | null;
  phaseExamKey: string;
  phaseExamPassed: boolean;
  phaseExamBestScore: number | null;
  phaseExamNeedsRemediation: boolean;
  isPhaseExamUnlocked: boolean;
  isPhaseExamReady: boolean;
  isPhaseFullyPassed: boolean;
  isPlacementRelevant: boolean;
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
  isSkipped: boolean,
  phaseExamResult: ExamResultRow | null = null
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
        isLocked: false,
      };
    }

    if (!activeLesson) {
      activeLesson = lesson;
      return {
        lesson,
        state: "active",
        bestScore: entry?.bestScore ?? null,
        isLocked: false,
      };
    }

    const state: ScriptLessonVisualState = entry ? "in_progress" : "upcoming";
    return {
      lesson,
      state,
      bestScore: entry?.bestScore ?? null,
      isLocked: state === "upcoming" && !isSkipped,
    };
  });

  const isCompleted = completedCount === SCRIPT_LESSONS.length;
  const phaseExamPassed = Boolean(phaseExamResult?.passed);
  const phaseExamNeedsRemediation = !phaseExamPassed && Boolean(phaseExamResult?.needsRemediation);
  const isPhaseExamUnlocked = isCompleted || phaseExamPassed || isSkipped;
  const isPhaseExamReady = isCompleted && !phaseExamPassed && !isSkipped;
  const isPhaseFullyPassed = phaseExamPassed || isSkipped;
  const isPlacementRelevant = !isPhaseFullyPassed && !isCompleted;

  return {
    lessons: items,
    completedCount,
    totalCount: SCRIPT_LESSONS.length,
    isCompleted,
    isSkipped,
    activeLesson,
    phaseExamKey: SCRIPT_PHASE_EXAM_KEY,
    phaseExamPassed,
    phaseExamBestScore: phaseExamResult ? phaseExamResult.bestScore : null,
    phaseExamNeedsRemediation,
    isPhaseExamUnlocked,
    isPhaseExamReady,
    isPhaseFullyPassed,
    isPlacementRelevant,
  };
}

function buildAcrophonicParts(nameLat: string, latinChar: string): AcrophonicNameParts | null {
  const cleanName = nameLat.trim();
  const cleanSound = latinChar.trim().toLowerCase();
  if (!cleanName || !cleanSound) return null;
  // For variant names like "Beṯ (zacht: v)", don't force misleading initial-letter highlighting
  if (cleanName.includes("(")) return null;
  const firstChar = Array.from(cleanName)[0];
  if (!firstChar) return null;
  if (firstChar.toLowerCase() === cleanSound[0]) {
    return {
      highlight: firstChar,
      rest: cleanName.slice(firstChar.length),
    };
  }
  return null;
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
    highlightSerto: candidate.highlightSerto || letter.sertoIsolated || null,
    latin: candidate.suraytLat,
    translationNl: candidate.translationNl,
    audioUrl: candidate.audioUrl,
    audioAltUrl: candidate.audioAltUrl,
  };
}

function buildLetterIntroCard(
  letter: AlphabetLetterItem,
  includeFormsAndWord: boolean
): ScriptIntroCard {
  const isRightOnly = letter.joiningType === "right_only";
  const hasLetterNameAudio = Boolean(letter.audioUrl && letter.audioKind === "letter_name");

  return {
    id: `intro_${letter.id}`,
    sertoMain: letter.sertoIsolated,
    soundDisplay: letter.latinChar,
    titleNl: letter.nameLat,
    acrophonicParts: buildAcrophonicParts(letter.nameLat, letter.latinChar),
    phoneticMirrorNl: PHONETIC_MIRROR_BY_ORDER[letter.orderSyriac] ?? null,
    contrastHint: includeFormsAndWord ? null : (CONTRAST_TWIN_BY_ORDER[letter.orderSyriac] ?? null),
    joiningRuleNl: isRightOnly ? "Verbindt alleen naar rechts" : "Verbindt twee kanten op",
    joiningType: letter.joiningType,
    forms: {
      isolated: letter.sertoIsolated,
      initial: letter.sertoInitial || letter.sertoIsolated,
      medial: letter.sertoMedial || "",
      final: letter.sertoFinal || letter.sertoIsolated,
    },
    exampleWord: includeFormsAndWord ? pickExampleForLetter(letter) : undefined,
    audioUrl: hasLetterNameAudio ? letter.audioUrl : null,
    audioAltUrl: hasLetterNameAudio ? letter.audioAltUrl : null,
  };
}

function buildVowelIntroCard(vowel: AlphabetVowelItem): ScriptIntroCard {
  const firstExample = vowel.examples.find((ex) => Boolean(ex.audioUrl)) ?? vowel.examples[0];
  const shortHint =
    vowel.position === "below"
      ? "Korte klinker onder de medeklinker"
      : vowel.position === "above"
        ? "Klinker boven de medeklinker"
        : "Klinker geschreven als letter";

  return {
    id: `intro_${vowel.id}`,
    sertoMain: formatVowelCarrierSerto(vowel.symbolSerto),
    soundDisplay: vowel.latinValue,
    titleNl: vowel.nameLat,
    acrophonicParts: null,
    phoneticMirrorNl: shortHint,
    contrastHint: null,
    exampleWord: firstExample
      ? {
          serto: firstExample.suraytSerto,
          highlightSerto: null,
          latin: firstExample.suraytLat,
          translationNl: firstExample.translationNl,
          audioUrl: firstExample.audioUrl,
          audioAltUrl: firstExample.audioAltUrl,
        }
      : undefined,
    audioUrl: vowel.audioUrl,
    audioAltUrl: vowel.audioAltUrl,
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
 * Splits target items into working-memory-safe micro-chunks of 2-3 items
 * (Cowan, 2001: 3 +/- 1 unchunked items).
 */
function splitIntoMicroChunks<T>(items: readonly T[]): T[][] {
  if (items.length <= 3) return items.length > 0 ? [[...items]] : [];
  const sizes =
    items.length === 7
      ? [2, 3, 2]
      : items.length === 8
        ? [3, 3, 2]
        : items.length === 9
          ? [3, 3, 3]
          : items.length === 4
            ? [2, 2]
            : items.length === 5
              ? [2, 3]
              : items.length === 6
                ? [3, 3]
                : [];

  const chunks: T[][] = [];
  if (sizes.length > 0) {
    let cursor = 0;
    for (const sz of sizes) {
      chunks.push(items.slice(cursor, cursor + sz));
      cursor += sz;
    }
    return chunks;
  }

  for (let i = 0; i < items.length; i += 3) {
    chunks.push(items.slice(i, i + 3));
  }
  return chunks;
}

/**
 * Builds an interleaved micro-loop deck of teach-first intro cards and immediate retrieval
 * questions for one script lesson.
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
  const steps: ScriptLessonStep[] = [];
  const introCards: ScriptIntroCard[] = [];
  const questions: AlphabetQuizQuestion[] = [];

  const pushIntro = (card: ScriptIntroCard) => {
    introCards.push(card);
    steps.push({ kind: "intro", card });
  };

  const pushQuestion = (q: AlphabetQuizQuestion | null) => {
    if (!q) return;
    questions.push(q);
    steps.push({ kind: "quiz", question: q });
  };

  if (lesson.mode === "vowels") {
    const suraytVowels = allVowels.filter(
      (v) => v.system === "surayt" && Boolean(v.symbolSerto && v.latinValue)
    );
    const vowelPool =
      suraytVowels.length >= 4
        ? suraytVowels
        : allVowels.filter((v) => Boolean(v.symbolSerto && v.latinValue));

    for (const chunk of splitIntoMicroChunks(vowelPool)) {
      for (const v of chunk) {
        pushIntro(buildVowelIntroCard(v));
      }
      for (const v of pickUnique(chunk, chunk.length, rng)) {
        pushQuestion(buildVowelToSoundQuestion(v, vowelPool, rng, questions.length));
      }
    }

    // Short mixed reinforcement burst + vocalized syllable decoding bridge toward Deel 2
    for (const v of pickUnique(vowelPool, Math.min(2, vowelPool.length), rng)) {
      pushQuestion(buildVowelToSoundQuestion(v, vowelPool, rng, questions.length));
    }
    const fallbackVowelId = vowelPool[0]?.id ?? "vowel_ftoho";
    for (const syl of pickUnique(VOCALIZED_SYLLABLES, 3, rng)) {
      pushQuestion(buildSyllableReadingQuestion(syl, rng, questions.length, fallbackVowelId));
    }

    return {
      lesson,
      steps,
      introCards,
      questions,
      totalQuizQuestions: questions.length,
    };
  }

  const targetSet = new Set(lesson.targetOrderSyriac);
  const cumulativeSet = new Set(lesson.cumulativeOrderSyriac);

  const targetLetters = allLetters.filter((l) => targetSet.has(l.orderSyriac));
  const cumulativeLetters = allLetters.filter((l) => cumulativeSet.has(l.orderSyriac));
  const isVariantLesson = lesson.mode === "forms_and_variants";

  const distractorPool =
    targetLetters.length + cumulativeLetters.length >= 6
      ? [...targetLetters, ...cumulativeLetters]
      : [...allLetters];

  if (lesson.mode === "base_letters") {
    const chunks = splitIntoMicroChunks(targetLetters);
    let qFlip = 0;

    for (const chunk of chunks) {
      for (const letter of chunk) {
        pushIntro(buildLetterIntroCard(letter, false));
      }

      // Immediate retrieval practice on the 2-3 letters just introduced
      for (const letter of pickUnique(chunk, chunk.length, rng)) {
        let q: AlphabetQuizQuestion | null = null;
        if (
          !silentMode &&
          qFlip % 2 === 0 &&
          letter.audioKind === "letter_name" &&
          letter.audioUrl
        ) {
          q = buildAudioToSertoQuestion(letter, distractorPool, rng, questions.length);
        } else {
          q = buildSertoToLatinQuestion(letter, distractorPool, rng, questions.length);
        }
        qFlip += 1;
        if (!q) {
          q = buildSertoToLatinQuestion(letter, allLetters, rng, questions.length);
        }
        pushQuestion(q);
      }
    }

    // Final consolidation burst: reverse recognition (Latin -> Serto) + cumulative review
    for (const letter of pickUnique(targetLetters, Math.min(2, targetLetters.length), rng)) {
      pushQuestion(buildLatinToSertoQuestion(letter, distractorPool, rng, questions.length));
    }
    for (const prevLetter of pickUnique(
      cumulativeLetters,
      Math.min(2, cumulativeLetters.length),
      rng
    )) {
      const q =
        !silentMode && prevLetter.audioKind === "letter_name" && prevLetter.audioUrl
          ? buildAudioToSertoQuestion(prevLetter, allLetters, rng, questions.length)
          : buildSertoToLatinQuestion(prevLetter, allLetters, rng, questions.length);
      pushQuestion(q);
    }
  } else {
    // Lesson 4: micro-loops of 3 variants + immediate sound/joining recognition
    const joiningCandidates = allLetters.filter(
      (l) =>
        Boolean(l.sertoMedial || l.sertoFinal) &&
        (l.sertoMedial || l.sertoFinal) !== l.sertoIsolated
    );
    const chunks = splitIntoMicroChunks(targetLetters);
    const pickedJoiners = pickUnique(joiningCandidates, Math.max(chunks.length, 4), rng);

    chunks.forEach((chunk, chunkIdx) => {
      for (const variant of chunk) {
        pushIntro(buildLetterIntroCard(variant, true));
      }
      for (const variant of pickUnique(chunk, Math.min(2, chunk.length), rng)) {
        pushQuestion(buildSertoToLatinQuestion(variant, allLetters, rng, questions.length));
      }
      const joiner = pickedJoiners[chunkIdx];
      if (joiner) {
        pushQuestion(buildJoiningToLetterQuestion(joiner, allLetters, rng, questions.length));
      }
    });

    for (const variant of pickUnique(targetLetters, Math.min(2, targetLetters.length), rng)) {
      pushQuestion(buildLatinToSertoQuestion(variant, allLetters, rng, questions.length));
    }
  }

  return {
    lesson,
    steps,
    introCards,
    questions,
    totalQuizQuestions: questions.length,
  };
}

/**
 * Builds a focused 5-question remediation or weak-character practice deck
 * targeting missed letter/vowel IDs (from Fasetoets 1 or SRS weak items).
 */
export function buildScriptRemediationDeck(
  targetItemIds: readonly string[],
  allLetters: readonly AlphabetLetterItem[],
  allVowels: readonly AlphabetVowelItem[],
  options: { silentMode?: boolean; rng?: () => number; count?: number } = {}
): AlphabetQuizQuestion[] {
  const { silentMode = false, rng = Math.random, count = 5 } = options;
  const letterById = new Map(allLetters.map((l) => [l.id, l]));
  const vowelById = new Map(allVowels.map((v) => [v.id, v]));
  const suraytVowels = allVowels.filter(
    (v) => v.system === "surayt" && Boolean(v.symbolSerto && v.latinValue)
  );
  const vowelPool = suraytVowels.length >= 4 ? suraytVowels : allVowels;

  const questions: AlphabetQuizQuestion[] = [];
  const uniqueIds = Array.from(new Set(targetItemIds));

  for (let i = 0; i < uniqueIds.length && questions.length < count; i++) {
    const id = uniqueIds[i];
    const letter = letterById.get(id);
    if (letter) {
      let q: AlphabetQuizQuestion | null = null;
      if (!silentMode && i % 3 === 0 && letter.audioKind === "letter_name" && letter.audioUrl) {
        q = buildAudioToSertoQuestion(letter, allLetters, rng, questions.length);
      } else if (i % 3 === 1) {
        q = buildLatinToSertoQuestion(letter, allLetters, rng, questions.length);
      }
      if (!q) q = buildSertoToLatinQuestion(letter, allLetters, rng, questions.length);
      if (q) questions.push(q);
      continue;
    }

    const vowel = vowelById.get(id);
    if (vowel) {
      const q = buildVowelToSoundQuestion(vowel, vowelPool, rng, questions.length);
      if (q) questions.push(q);
    }
  }

  // Pad up to `count` questions with base letters if fewer than 5 specific items were missed
  const fallbackPool = pickUnique(allLetters, Math.max(count, 6), rng);
  let cursor = 0;
  while (questions.length < count && cursor < fallbackPool.length) {
    const q = buildSertoToLatinQuestion(fallbackPool[cursor], allLetters, rng, questions.length);
    if (q) questions.push(q);
    cursor += 1;
  }

  return questions;
}
