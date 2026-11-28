import { SentenceRow, SkillPillar, WordRow } from "../db/schema";
import { DueReviewCard } from "../db/queries/analytics";
import {
  pickPhonologicalDistractors,
  splitSertoGraphemes,
} from "./suraytLinguistics";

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

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Bouwt 4 unieke keuzes (1 juist + 3 afleiders). Gebruikt fonologisch verwante
 * afleiders bij 'audio_only' zodat het gehoor echt minimale paren onderscheidt.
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
 * Bouwt 4 opties voor een Mini-Dialoog luistervraag uit echte hoofdstukzinnen.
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
 * Bouwt een 2+2 scaffolded multi-skill les-sessie met strikte 2-kanaals focus:
 * - Blok A: Audio-eerst Intro (1 & 2) -> Receptief (Surayt -> NL)
 * - Blok B: Audio-eerst Intro (3 & 4) -> Receptief (Surayt -> NL)
 * - Blok C: Multi-skill (Puur Luisteren met fonologische afleiders, Puur Serto Lezen,
 *           RTL Serto-letterbouwer / Fonetisch Typen)
 * - Optioneel Blok D: 1 echte Mini-Dialoog luistervraag uit dit hoofdstuk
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

  // Blok A: Ontdek 1 & 2 -> Receptief toetsen -> 1 Spreek-stap
  for (const w of groupA) pushStep("intro", w);
  for (const w of shuffle(groupA)) pushStep("surayt_to_nl", w);
  const speakA = groupA.find((w) => Boolean(w.audioUrl));
  if (speakA) pushStep("speak_shadow", speakA);

  // Blok B: Ontdek 3 & 4 -> Receptief toetsen -> 1 Spreek-stap
  if (groupB.length > 0) {
    for (const w of groupB) pushStep("intro", w);
    for (const w of shuffle(groupB)) pushStep("surayt_to_nl", w);
    const speakB = groupB.find((w) => Boolean(w.audioUrl));
    if (speakB) pushStep("speak_shadow", speakB);
  }

  // Blok C: 1 vraag per woord in roterende moeilijkere modaliteiten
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

  // Blok D: 1 echte Mini-Dialoog luistervraag als het hoofdstuk >= 4 zinnen heeft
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
 * SRS Modaliteits-Rotatie: kiest voor elke herhalingskaart automatisch de volgende
 * nog niet beheerste vaardigheid (Luisteren -> Puur Serto -> Letterbouwer/Typen),
 * met automatische Zow'e-afbouw voor review/mastered kaarten.
 */
export function buildReviewStepForCard(
  card: DueReviewCard,
  distractorPool: WordRow[],
  seq: number
): LessonStep {
  const passed = new Set(card.passedPillars);
  const graphemes = splitSertoGraphemes(card.word.suraytSerto);
  const useUnvocalized =
    card.status === "review" || card.status === "mastered";

  let type: LessonStepType;
  if (card.repetitions === 0 && !passed.has("vocabulary")) {
    type = "surayt_to_nl";
  } else if (!passed.has("listening") && card.word.audioUrl) {
    type = "audio_only";
  } else if (!passed.has("serto_reading")) {
    type = "serto_only_to_nl";
  } else if (!passed.has("grammar_roots")) {
    type =
      graphemes.length >= 2 && graphemes.length <= 9
        ? "serto_tile_build"
        : "nl_to_surayt_type";
  } else {
    // Alle 4 kanalen al 1x gehaald -> roteer op basis van repetities
    const cycle: LessonStepType[] = [
      "audio_only",
      "serto_only_to_nl",
      graphemes.length >= 2 && graphemes.length <= 9
        ? "serto_tile_build"
        : "nl_to_surayt_type",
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
