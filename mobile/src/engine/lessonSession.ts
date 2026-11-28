import { SkillPillar, WordRow } from "../db/schema";

export type LessonStepType =
  | "intro"
  | "surayt_to_nl"
  | "nl_to_surayt"
  | "audio_only";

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
  options: LessonOption[];
  skillPillar: SkillPillar;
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
 * Bouwt 4 unieke keuzes (1 juist + 3 afleiders) zonder dubbele Nederlandse vertalingen
 * of dubbele Surayt-vormen.
 */
export function buildOptionsForWord(
  target: WordRow,
  pool: WordRow[],
  mode: "nl" | "surayt"
): LessonOption[] {
  const seenNl = new Set<string>([target.translationNl.trim().toLowerCase()]);
  const seenLat = new Set<string>([target.suraytLat.trim().toLowerCase()]);

  const distractors: WordRow[] = [];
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
 * Bouwt een wetenschappelijk onderbouwde 2+2 scaffolded micro-sessie:
 * - Blok A: Intro Woord 1 & 2 -> Toets Woord 1 & 2 (Surayt -> NL)
 * - Blok B: Intro Woord 3 & 4 -> Toets Woord 3 & 4 (Surayt -> NL)
 * - Blok C: Samen toetsen met oplopende moeilijkheid (NL -> Surayt + Puur Luisteren)
 */
export function buildLessonSteps(
  batchWords: WordRow[],
  distractorPool: WordRow[]
): LessonStep[] {
  if (batchWords.length === 0) return [];

  const steps: LessonStep[] = [];
  let seq = 0;

  const pushStep = (type: LessonStepType, word: WordRow) => {
    seq += 1;
    if (type === "intro") {
      steps.push({
        stepKey: `step_${seq}_intro_${word.id}`,
        type,
        word,
        options: [],
        skillPillar: "vocabulary",
      });
      return;
    }

    const optMode = type === "nl_to_surayt" ? "surayt" : "nl";
    steps.push({
      stepKey: `step_${seq}_${type}_${word.id}`,
      type,
      word,
      options: buildOptionsForWord(word, distractorPool, optMode),
      skillPillar: type === "audio_only" ? "listening" : "vocabulary",
    });
  };

  // 2+2 Progressive Scaffolding (Cowan 2001; Sweller 1988)
  const groupA = batchWords.slice(0, 2);
  const groupB = batchWords.slice(2, 4);

  // Blok A: Ontdek 1 & 2 -> Receptief toetsen
  for (const w of groupA) pushStep("intro", w);
  for (const w of shuffle(groupA)) pushStep("surayt_to_nl", w);

  // Blok B: Ontdek 3 & 4 -> Receptief toetsen
  if (groupB.length > 0) {
    for (const w of groupB) pushStep("intro", w);
    for (const w of shuffle(groupB)) pushStep("surayt_to_nl", w);
  }

  // Blok C: Gecombineerd met oplopende moeilijkheid (NL -> Surayt + Puur Luisteren)
  const mixed = shuffle(batchWords);
  mixed.forEach((w, idx) => {
    const canListen = Boolean(w.audioUrl);
    if (canListen && idx % 2 === 1) {
      pushStep("audio_only", w);
    } else {
      pushStep("nl_to_surayt", w);
    }
  });

  return steps;
}
