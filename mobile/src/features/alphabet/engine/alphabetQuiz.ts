import { AlphabetLetterItem, AlphabetVowelItem } from "../../../core/db/repositories";

export type AlphabetQuestionType =
  "audio_to_serto" | "serto_to_latin" | "latin_to_serto" | "joining_to_letter" | "vowel_to_sound";

const SYRIAC_COMBINING_MARK_RE = /^[\u0730-\u074A]+$/;

/**
 * Renders standalone Syriac combining Zow'e vowel marks on a visible Beṯ carrier (ܒ)
 * so Android never displays an ugly Unicode dotted circle (◌).
 */
export function formatVowelCarrierSerto(symbolSerto: string): string {
  const trimmed = symbolSerto.trim();
  if (!trimmed) return "";
  if (SYRIAC_COMBINING_MARK_RE.test(trimmed)) {
    return `ܒ${trimmed}`;
  }
  return trimmed;
}

export interface AlphabetQuizOption {
  id: string;
  label: string;
  sublabel?: string;
  isSerto: boolean;
}

export interface AlphabetQuizQuestion {
  id: string;
  type: AlphabetQuestionType;
  promptTitleNl: string;
  promptSerto?: string;
  promptSubtitleNl?: string;
  audioUrl?: string | null;
  audioAltUrl?: string | null;
  options: AlphabetQuizOption[];
  correctOptionId: string;
  explanationNl: string;
}

export type AlphabetQuizFocus = "all" | "letters" | "vowels";

export interface BuildAlphabetQuizOptions {
  count?: number;
  silentMode?: boolean;
  focus?: AlphabetQuizFocus;
  rng?: () => number;
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickDistinctDistractors<T>(
  pool: readonly T[],
  excludeKey: string,
  getKey: (item: T) => string,
  count: number,
  rng: () => number
): T[] {
  const seen = new Set<string>([excludeKey]);
  const picked: T[] = [];
  for (const candidate of shuffleWithRng(pool, rng)) {
    const key = getKey(candidate);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    picked.push(candidate);
    if (picked.length >= count) break;
  }
  return picked;
}

export function buildAudioToSertoQuestion(
  target: AlphabetLetterItem,
  allLetters: readonly AlphabetLetterItem[],
  rng: () => number,
  idx: number
): AlphabetQuizQuestion | null {
  // Only ask "which letter do you hear?" for letters with genuine spoken letter-name recordings
  if (!target.audioUrl || target.audioKind !== "letter_name") return null;
  const distractors = pickDistinctDistractors(
    allLetters,
    target.sertoIsolated,
    (l) => l.sertoIsolated,
    3,
    rng
  );
  if (distractors.length < 3) return null;

  const options = shuffleWithRng(
    [target, ...distractors].map((l) => ({
      id: l.id,
      label: l.sertoIsolated,
      isSerto: true,
    })),
    rng
  );

  return {
    id: `aq_audio_${idx}_${target.id}`,
    type: "audio_to_serto",
    promptTitleNl: "Welke Serto-letter hoor je?",
    promptSubtitleNl: "Tik op de luidspreker om opnieuw te luisteren",
    audioUrl: target.audioUrl,
    audioAltUrl: target.audioAltUrl,
    options,
    correctOptionId: target.id,
    explanationNl: `${target.nameLat} (${target.latinUpper} / ${target.latinChar}) klinkt als "${target.phoneticValue}".`,
  };
}

export function buildSertoToLatinQuestion(
  target: AlphabetLetterItem,
  allLetters: readonly AlphabetLetterItem[],
  rng: () => number,
  idx: number
): AlphabetQuizQuestion | null {
  const distractors = pickDistinctDistractors(
    allLetters,
    target.latinChar.toLowerCase(),
    (l) => l.latinChar.toLowerCase(),
    3,
    rng
  );
  if (distractors.length < 3) return null;

  const options = shuffleWithRng(
    [target, ...distractors].map((l) => ({
      id: l.id,
      label: `${l.latinUpper} / ${l.latinChar}`,
      sublabel: l.nameLat,
      isSerto: false,
    })),
    rng
  );

  return {
    id: `aq_latin_${idx}_${target.id}`,
    type: "serto_to_latin",
    promptTitleNl: "Welke klank hoort bij deze letter?",
    promptSerto: target.sertoIsolated,
    audioUrl: target.audioUrl,
    audioAltUrl: target.audioAltUrl,
    options,
    correctOptionId: target.id,
    explanationNl: `${target.nameLat} wordt geschreven als "${target.latinChar}" (${target.phoneticValue}).`,
  };
}

export function buildLatinToSertoQuestion(
  target: AlphabetLetterItem,
  allLetters: readonly AlphabetLetterItem[],
  rng: () => number,
  idx: number
): AlphabetQuizQuestion | null {
  const distractors = pickDistinctDistractors(
    allLetters,
    target.sertoIsolated,
    (l) => l.sertoIsolated,
    3,
    rng
  );
  if (distractors.length < 3) return null;

  const options = shuffleWithRng(
    [target, ...distractors].map((l) => ({
      id: l.id,
      label: l.sertoIsolated,
      isSerto: true,
    })),
    rng
  );

  return {
    id: `aq_to_serto_${idx}_${target.id}`,
    type: "latin_to_serto",
    promptTitleNl: `Welke Serto-letter is "${target.nameLat}" (${target.latinChar})?`,
    promptSubtitleNl: `Klank: ${target.phoneticValue}`,
    audioUrl: target.audioUrl,
    audioAltUrl: target.audioAltUrl,
    options,
    correctOptionId: target.id,
    explanationNl: `${target.nameLat} (${target.latinChar}) schrijf je als ${target.sertoIsolated}.`,
  };
}

export function buildJoiningToLetterQuestion(
  target: AlphabetLetterItem,
  allLetters: readonly AlphabetLetterItem[],
  rng: () => number,
  idx: number
): AlphabetQuizQuestion | null {
  const joinedForm = target.sertoMedial || target.sertoFinal || target.sertoInitial;
  if (!joinedForm || joinedForm === target.sertoIsolated) return null;

  const distractors = pickDistinctDistractors(
    allLetters,
    target.sertoIsolated,
    (l) => l.sertoIsolated,
    3,
    rng
  );
  if (distractors.length < 3) return null;

  const formLabel = target.sertoMedial
    ? "middenvorm"
    : target.sertoFinal
      ? "eindvorm"
      : "beginvorm";

  const options = shuffleWithRng(
    [target, ...distractors].map((l) => ({
      id: l.id,
      label: l.sertoIsolated,
      sublabel: `${l.latinChar} (${l.nameLat})`,
      isSerto: true,
    })),
    rng
  );

  return {
    id: `aq_join_${idx}_${target.id}`,
    type: "joining_to_letter",
    promptTitleNl: `Van welke losse letter is dit de ${formLabel}?`,
    promptSerto: joinedForm,
    promptSubtitleNl:
      target.joiningType === "right_only"
        ? "Let op: rechts-verbindende letter"
        : "Tweezijdig verbindende letter",
    audioUrl: target.audioUrl,
    audioAltUrl: target.audioAltUrl,
    options,
    correctOptionId: target.id,
    explanationNl: `Dit is de ${formLabel} van ${target.nameLat} (${target.latinChar}).`,
  };
}

export function buildVowelToSoundQuestion(
  target: AlphabetVowelItem,
  allVowels: readonly AlphabetVowelItem[],
  rng: () => number,
  idx: number
): AlphabetQuizQuestion | null {
  if (!target.symbolSerto || !target.latinValue) return null;

  const distractors = pickDistinctDistractors(
    allVowels,
    target.latinValue.toLowerCase(),
    (v) => v.latinValue.toLowerCase(),
    3,
    rng
  );
  if (distractors.length < 3) return null;

  const options = shuffleWithRng(
    [target, ...distractors].map((v) => ({
      id: v.id,
      label: v.latinValue,
      sublabel: v.nameLat,
      isSerto: false,
    })),
    rng
  );

  return {
    id: `aq_vowel_${idx}_${target.id}`,
    type: "vowel_to_sound",
    promptTitleNl: "Welke klinkerklank geeft dit Zow'o-teken aan?",
    promptSerto: formatVowelCarrierSerto(target.symbolSerto),
    promptSubtitleNl: target.isShort ? "Korte klinker (onder de letter)" : target.nameLat,
    audioUrl: target.audioUrl,
    audioAltUrl: target.audioAltUrl,
    options,
    correctOptionId: target.id,
    explanationNl: `${target.nameLat} klinkt als "${target.latinValue}". ${target.explanationNl}`,
  };
}

/**
 * Generates a balanced, mixed-modality Surayt alphabet practice round.
 * Respects silentMode by omitting listening-only prompts when muted.
 */
export function buildAlphabetQuiz(
  letters: readonly AlphabetLetterItem[],
  vowels: readonly AlphabetVowelItem[],
  options: BuildAlphabetQuizOptions = {}
): AlphabetQuizQuestion[] {
  const { count = 10, silentMode = false, focus = "all", rng = Math.random } = options;
  if (letters.length < 4) return [];

  const shuffledLetters = shuffleWithRng(letters, rng);
  const spokenLetterNames = shuffleWithRng(
    letters.filter((l) => l.audioKind === "letter_name" && Boolean(l.audioUrl)),
    rng
  );
  const preferredSuraytVowels = vowels.filter(
    (v) => v.system === "surayt" && Boolean(v.symbolSerto && v.latinValue)
  );
  const symbolVowels = shuffleWithRng(
    preferredSuraytVowels.length >= 4
      ? preferredSuraytVowels
      : vowels.filter((v) => Boolean(v.symbolSerto && v.latinValue)),
    rng
  );

  const questions: AlphabetQuizQuestion[] = [];
  let letterIdx = 0;
  let audioLetterIdx = 0;
  let vowelIdx = 0;

  let pattern: AlphabetQuestionType[];
  if (focus === "vowels" && symbolVowels.length >= 4) {
    pattern = ["vowel_to_sound"];
  } else if (focus === "letters") {
    pattern = silentMode
      ? ["serto_to_latin", "joining_to_letter", "latin_to_serto"]
      : ["audio_to_serto", "serto_to_latin", "joining_to_letter"];
  } else {
    pattern = silentMode
      ? ["serto_to_latin", "joining_to_letter", "serto_to_latin", "vowel_to_sound"]
      : ["audio_to_serto", "serto_to_latin", "joining_to_letter", "vowel_to_sound"];
  }

  for (let step = 0; step < count * 3 && questions.length < count; step++) {
    const desiredType = pattern[step % pattern.length];
    const letter = shuffledLetters[letterIdx % shuffledLetters.length];
    let q: AlphabetQuizQuestion | null = null;

    if (desiredType === "audio_to_serto" && spokenLetterNames.length > 0) {
      const audioLetter = spokenLetterNames[audioLetterIdx % spokenLetterNames.length];
      audioLetterIdx += 1;
      q = buildAudioToSertoQuestion(audioLetter, letters, rng, questions.length);
    } else if (desiredType === "serto_to_latin") {
      letterIdx += 1;
      q = buildSertoToLatinQuestion(letter, letters, rng, questions.length);
    } else if (desiredType === "latin_to_serto") {
      letterIdx += 1;
      q = buildLatinToSertoQuestion(letter, letters, rng, questions.length);
    } else if (desiredType === "joining_to_letter") {
      letterIdx += 1;
      q = buildJoiningToLetterQuestion(letter, letters, rng, questions.length);
    } else if (desiredType === "vowel_to_sound" && symbolVowels.length >= 4) {
      const vowel = symbolVowels[vowelIdx % symbolVowels.length];
      vowelIdx += 1;
      q = buildVowelToSoundQuestion(vowel, symbolVowels, rng, questions.length);
    }

    if (!q) {
      q = buildSertoToLatinQuestion(letter, letters, rng, questions.length);
    }
    if (q) {
      questions.push(q);
    }
  }

  return questions;
}
