import { LessonRoundMeta } from "../../../engine/learningPathMeta";
import { cleanSertoDisplay } from "../../../engine/suraytLinguistics";

export type ActivePathCardTone = "primary" | "terracotta" | "saffron";

export interface ActivePathCardModel {
  tone: ActivePathCardTone;
  kickerNl: string;
  titleNl: string;
  subtitleNl?: string;
  sertoText?: string;
  latinSubtitleNl?: string;
  progressPercent?: number;
  footerMetaNl: string;
  ctaLabelNl: string;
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
 * Separates the task type and chapter number into the kicker so the chapter title never truncates.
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
      footerMetaNl: "Verplicht voor nieuwe poging",
      ctaLabelNl: "Oefen fouten",
    };
  }

  if (isReadyForExam) {
    return {
      tone: "primary",
      kickerNl: `HOOFDSTUK ${orderIndex}: TOETS`,
      titleNl: shortTitle,
      subtitleNl: "12 vragen, bewijs je beheersing",
      footerMetaNl: "Min. 80% om te slagen",
      ctaLabelNl: "Start toets",
    };
  }

  const hasProgress = learnedWords > 0;
  const cleanedSerto = cleanSertoDisplay(titleSuraytSerto);

  return {
    tone: "primary",
    kickerNl: `HOOFDSTUK ${orderIndex}`,
    titleNl: shortTitle,
    sertoText: cleanedSerto || undefined,
    latinSubtitleNl: titleSuraytLat ? `(${titleSuraytLat})` : undefined,
    progressPercent: hasProgress ? progressPercent : undefined,
    footerMetaNl: hasProgress
      ? `Ronde ${roundMeta.currentRound}/${roundMeta.totalRounds} (${learnedWords}/${totalWords})`
      : `${totalWords} woorden in dit hoofdstuk`,
    ctaLabelNl: hasProgress ? "Ga verder" : "Start les",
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
      footerMetaNl: "Verplicht voor nieuwe poging",
      ctaLabelNl: "Oefen fouten",
    };
  }

  return {
    tone: "saffron",
    kickerNl: `FASETOETS ${displayPhaseNum}`,
    titleNl: phaseTitle,
    subtitleNl: isScriptPhase
      ? "20 vragen, 4 pijlers → Ontgrendel Deel 2"
      : "20 vragen → Rond deze fase af",
    footerMetaNl: `Eindtoets van fase ${displayPhaseNum}`,
    ctaLabelNl: "Start toets",
  };
}

/**
 * Builds the view model for an active Part 1 script lesson card (S1..S5).
 */
export function buildScriptLessonActiveCardModel(
  input: ScriptLessonActiveCardInput
): ActivePathCardModel {
  return {
    tone: "primary",
    kickerNl: `SCHRIFTLES S${input.order}`,
    titleNl: input.dashboardTitleNl,
    subtitleNl: input.roundMetaNl,
    sertoText: input.sertoPreview || undefined,
    footerMetaNl: "Deel 1 (Het Schrift)",
    ctaLabelNl: "Start les",
  };
}
