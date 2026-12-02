import { LessonRoundMeta } from "../../../engine/learningPathMeta";
import { cleanSertoDisplay } from "../../../engine/suraytLinguistics";

export type ActivePathCardTone = "primary" | "terracotta" | "saffron";

export interface ActivePathCardModel {
  tone: ActivePathCardTone;
  kickerNl?: string;
  titleNl: string;
  subtitleNl?: string;
  sertoText?: string;
  latinSubtitleNl?: string;
  metaNl?: string;
  progressPercent?: number;
  accessibilityActionNl: string;
}

export interface ChapterActiveCardInput {
  orderIndex: number;
  shortTitle: string;
  titleSuraytSerto: string;
  titleSuraytLat: string;
  learnedWords: number;
  totalWords: number;
  progressPercent: number;
  roundMeta: LessonRoundMeta;
  isReadyForExam: boolean;
  isNeedsRemediation: boolean;
}

export interface PhaseExamActiveCardInput {
  displayPhaseNum: number;
  phaseTitle: string;
  needsRemediation: boolean;
  isScriptPhase?: boolean;
}

export interface ScriptLessonActiveCardInput {
  order: number;
  dashboardTitleNl: string;
  roundMetaNl: string;
  sertoPreview: string;
}

/**
 * Builds the view model for an active chapter card (lesson, ready for exam, or remediation).
 * Regular lessons omit the chapter-number kicker because the rail node already displays the number.
 * Exam and remediation states use a short kicker so the chapter title never gets a prefix or truncates.
 */
export function buildChapterActiveCardModel(input: ChapterActiveCardInput): ActivePathCardModel {
  const {
    orderIndex,
    shortTitle,
    titleSuraytSerto,
    titleSuraytLat,
    learnedWords,
    totalWords,
    progressPercent,
    roundMeta,
    isReadyForExam,
    isNeedsRemediation,
  } = input;

  if (isNeedsRemediation) {
    return {
      tone: "terracotta",
      kickerNl: `HOOFDSTUK ${orderIndex}: FOUTEN OEFENEN`,
      titleNl: shortTitle,
      subtitleNl: "5 fouten oefenen voor herkansing",
      accessibilityActionNl: "Oefen fouten",
    };
  }

  if (isReadyForExam) {
    return {
      tone: "primary",
      kickerNl: `HOOFDSTUK ${orderIndex}: TOETS`,
      titleNl: shortTitle,
      subtitleNl: "12 vragen, bewijs je beheersing",
      accessibilityActionNl: "Start toets",
    };
  }

  const hasProgress = learnedWords > 0;
  const cleanedSerto = cleanSertoDisplay(titleSuraytSerto);

  return {
    tone: "primary",
    titleNl: shortTitle,
    sertoText: cleanedSerto || undefined,
    latinSubtitleNl: titleSuraytLat ? `(${titleSuraytLat})` : undefined,
    metaNl: hasProgress
      ? `Ronde ${roundMeta.currentRound}/${roundMeta.totalRounds} (${learnedWords}/${totalWords})`
      : undefined,
    progressPercent: hasProgress ? progressPercent : undefined,
    accessibilityActionNl: hasProgress ? "Ga verder met les" : "Start les",
  };
}

/**
 * Builds the view model for an active phase exam card (including Phase 1: Het Schrift).
 */
export function buildPhaseExamActiveCardModel(
  input: PhaseExamActiveCardInput
): ActivePathCardModel {
  const { displayPhaseNum, phaseTitle, needsRemediation, isScriptPhase = false } = input;

  if (needsRemediation) {
    return {
      tone: "terracotta",
      kickerNl: `FASETOETS ${displayPhaseNum}: FOUTEN OEFENEN`,
      titleNl: phaseTitle,
      subtitleNl: "5 fouten oefenen voor herkansing",
      accessibilityActionNl: "Oefen fouten",
    };
  }

  return {
    tone: "saffron",
    kickerNl: `FASETOETS ${displayPhaseNum}`,
    titleNl: phaseTitle,
    subtitleNl: isScriptPhase
      ? "20 vragen, 4 pijlers → Ontgrendel Deel 2"
      : "20 vragen → Rond deze fase af",
    accessibilityActionNl: "Start fasetoets",
  };
}

/**
 * Builds the view model for an active Part 1 script lesson card (S1..S5).
 * Omits a duplicate S-number kicker because the rail node already displays S1..S5.
 */
export function buildScriptLessonActiveCardModel(
  input: ScriptLessonActiveCardInput
): ActivePathCardModel {
  return {
    tone: "primary",
    titleNl: input.dashboardTitleNl,
    subtitleNl: input.roundMetaNl,
    sertoText: input.sertoPreview || undefined,
    accessibilityActionNl: `Start schriftles S${input.order}`,
  };
}
