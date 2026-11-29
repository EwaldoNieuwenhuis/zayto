import { SentenceRow, SkillPillar, WordRow } from "../db/schema";
import { DueReviewCard } from "../db/queries/analytics";
import { shuffle } from "../core/utils/arrayUtils";
import { pickPhonologicalDistractors, splitSertoGraphemes } from "./suraytLinguistics";

export type LessonStepType =
  | "intro"
  | "speak_shadow"
  | "surayt_to_nl"
  | "serto_only_to_nl"
  | "nl_to_surayt"
  | "nl_to_surayt_type"
  | "serto_tile_build"
  | "audio_only"
  | "dialogue_listen";

export interface LessonOption {
  id: string;
  wordId: string;
  labelPrimary: string;
  labelSecondary?: string;
  isCorrect: boolean;
}

export interface LessonStep {
  stepKey: string;
  type: LessonStepType;
  word: WordRow;
  sentence?: SentenceRow;
  options: LessonOption[];
  skillPillar: SkillPillar;
  repetitions?: number;
  useUnvocalizedSerto?: boolean;
  isRetry?: boolean;
}

/**
 * Builds 4 unique multiple-choice options (1 correct + 3 distractors).
 * Uses phonologically similar distractors for 'audio_only' to train minimal-pair listening.
 */
export function buildOptionsForWord(
  target: WordRow,
  pool: WordRow[],
  mode: "nl" | "surayt",
  usePhonological = false
): LessonOption[] {
  let distractors: WordRow[] = [];

  if (usePhonological) {
    distractors = pickPhonologicalDistractors(target, pool, 3);
  } else {
    const seenNl = new Set<string>([target.translationNl.trim().toLowerCase()]);
    const seenLat = new Set<string>([target.suraytLat.trim().toLowerCase()]);
    for (const candidate of shuffle(pool)) {
      if (candidate.id === target.id) continue;
      const nlKey = candidate.translationNl.trim().toLowerCase();
      const latKey = candidate.suraytLat.trim().toLowerCase();
      if (!nlKey || !latKey) continue;
      if (seenNl.has(nlKey) || seenLat.has(latKey)) continue;
      seenNl.add(nlKey);
      seenLat.add(latKey);
      distractors.push(candidate);
      if (distractors.length === 3) break;
    }
  }

  const allChoices = shuffle([target, ...distractors]);
  return allChoices.map((w, idx) => {
    if (mode === "surayt") {
      return {
        id: `${target.id}_opt_${idx}_${w.id}`,
        wordId: w.id,
        labelPrimary: w.suraytSerto,
        labelSecondary: w.suraytLat,
        isCorrect: w.id === target.id,
      };
    }
    return {
      id: `${target.id}_opt_${idx}_${w.id}`,
      wordId: w.id,
      labelPrimary: w.translationNl,
      isCorrect: w.id === target.id,
    };
  });
}

/**
 * Builds 4 options for a mini-dialogue listening question from chapter sentences.
 */
export function buildDialogueOptions(
  target: SentenceRow,
  allSentences: SentenceRow[]
): LessonOption[] {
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
    id: `${target.id}_dopt_${idx}_${s.id}`,
    wordId: s.id,
    labelPrimary: s.translationNl,
    isCorrect: s.id === target.id,
  }));
}

/**
 * Builds a 2+2 scaffolded multi-skill lesson session with strict 2-channel focus:
 * - Block A: Audio-first Intro (1 & 2) -> Receptive (Surayt -> NL) -> Speaking shadow
 * - Block B: Audio-first Intro (3 & 4) -> Receptive (Surayt -> NL) -> Speaking shadow
 * - Block C: Multi-skill (Audio-only with phonological distractors, Pure Serto reading,
 *            RTL Serto tile builder / Phonetic typing)
 * - Optional Block D: 1 mini-dialogue listening question from the chapter
 */
export function buildLessonSteps(
  batchWords: WordRow[],
  distractorPool: WordRow[],
  dialogueSentences: SentenceRow[] = []
): LessonStep[] {
  if (batchWords.length === 0) return [];

  const steps: LessonStep[] = [];
  let seq = 0;

  const pushStep = (type: LessonStepType, word: WordRow) => {
    seq += 1;
    if (type === "intro" || type === "speak_shadow") {
      steps.push({
        stepKey: `step_${seq}_${type}_${word.id}`,
        type,
        word,
        options: [],
        skillPillar: type === "speak_shadow" ? "listening" : "vocabulary",
        repetitions: 0,
      });
      return;
    }

    if (type === "nl_to_surayt_type" || type === "serto_tile_build") {
      steps.push({
        stepKey: `step_${seq}_${type}_${word.id}`,
        type,
        word,
        options: [],
        skillPillar: "grammar_roots",
        repetitions: 0,
      });
      return;
    }

    const optMode = type === "nl_to_surayt" ? "surayt" : "nl";
    const isAudio = type === "audio_only";
    steps.push({
      stepKey: `step_${seq}_${type}_${word.id}`,
      type,
      word,
      options: buildOptionsForWord(word, distractorPool, optMode, isAudio),
      skillPillar: isAudio
        ? "listening"
        : type === "serto_only_to_nl"
          ? "serto_reading"
          : "vocabulary",
      repetitions: 0,
    });
  };

  const groupA = batchWords.slice(0, 2);
  const groupB = batchWords.slice(2, 4);

  // Block A: Discover 1 & 2 -> Receptive quiz -> 1 Speaking step
  for (const w of groupA) pushStep("intro", w);
  for (const w of shuffle(groupA)) pushStep("surayt_to_nl", w);
  const speakA = groupA.find((w) => Boolean(w.audioUrl));
  if (speakA) pushStep("speak_shadow", speakA);

  // Block B: Discover 3 & 4 -> Receptive quiz -> 1 Speaking step
  if (groupB.length > 0) {
    for (const w of groupB) pushStep("intro", w);
    for (const w of shuffle(groupB)) pushStep("surayt_to_nl", w);
    const speakB = groupB.find((w) => Boolean(w.audioUrl));
    if (speakB) pushStep("speak_shadow", speakB);
  }

  // Block C: 1 question per word across rotating harder modalities
  const mixed = shuffle(batchWords);
  mixed.forEach((w, idx) => {
    const graphemes = splitSertoGraphemes(w.suraytSerto);
    if (idx === 0 && w.audioUrl) {
      pushStep("audio_only", w);
    } else if (idx === 1) {
      pushStep("serto_only_to_nl", w);
    } else if (idx === 2 && graphemes.length >= 2 && graphemes.length <= 9) {
      pushStep("serto_tile_build", w);
    } else {
      pushStep("nl_to_surayt_type", w);
    }
  });

  // Block D: 1 mini-dialogue listening question when the chapter has >= 4 sentences
  if (dialogueSentences.length >= 4) {
    const picked = shuffle(dialogueSentences)[0];
    seq += 1;
    steps.push({
      stepKey: `step_${seq}_dialogue_${picked.id}`,
      type: "dialogue_listen",
      word: batchWords[0],
      sentence: picked,
      options: buildDialogueOptions(picked, dialogueSentences),
      skillPillar: "listening",
    });
  }

  return steps;
}

/**
 * SRS Modality Rotation: selects the next unmastered skill channel per review card
 * (Listening -> Pure Serto -> Tile Builder / Typing) with automatic Zow'e fading
 * for review/mastered cards.
 */
export function buildReviewStepForCard(
  card: DueReviewCard,
  distractorPool: WordRow[],
  seq: number,
  silentMode = false
): LessonStep {
  const passed = new Set(card.passedPillars);
  const graphemes = splitSertoGraphemes(card.word.suraytSerto);
  const useUnvocalized = card.status === "review" || card.status === "mastered";

  let type: LessonStepType;
  if (card.repetitions === 0 && !passed.has("vocabulary")) {
    type = "surayt_to_nl";
  } else if (!silentMode && !passed.has("listening") && card.word.audioUrl) {
    type = "audio_only";
  } else if (!passed.has("serto_reading")) {
    type = "serto_only_to_nl";
  } else if (!passed.has("grammar_roots")) {
    type =
      graphemes.length >= 2 && graphemes.length <= 9 ? "serto_tile_build" : "nl_to_surayt_type";
  } else {
    // All channels already passed once -> rotate based on repetition count
    const cycle: LessonStepType[] = silentMode
      ? [
          "serto_only_to_nl",
          graphemes.length >= 2 && graphemes.length <= 9 ? "serto_tile_build" : "nl_to_surayt_type",
          "nl_to_surayt_type",
        ]
      : [
          "audio_only",
          "serto_only_to_nl",
          graphemes.length >= 2 && graphemes.length <= 9 ? "serto_tile_build" : "nl_to_surayt_type",
          "nl_to_surayt_type",
        ];
    type = cycle[card.repetitions % cycle.length];
  }

  if (type === "serto_tile_build" || type === "nl_to_surayt_type") {
    return {
      stepKey: `rev_${seq}_${type}_${card.word.id}`,
      type,
      word: card.word,
      options: [],
      skillPillar: "grammar_roots",
      repetitions: card.repetitions,
      useUnvocalizedSerto: useUnvocalized,
    };
  }

  const isAudio = type === "audio_only";
  return {
    stepKey: `rev_${seq}_${type}_${card.word.id}`,
    type,
    word: card.word,
    options: buildOptionsForWord(card.word, distractorPool, "nl", isAudio),
    skillPillar: isAudio
      ? "listening"
      : type === "serto_only_to_nl"
        ? "serto_reading"
        : "vocabulary",
    repetitions: card.repetitions,
    useUnvocalizedSerto: useUnvocalized,
  };
}
