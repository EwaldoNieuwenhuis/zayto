import { getDisplayPhaseNumber, getShortLessonTitle } from "../../../engine/learningPathMeta";
import { LearningProgressSnapshot, PhaseProgressSummary } from "../../../engine/learningProgress";
import { ScriptPhaseSummary } from "../../alphabet/engine/scriptCurriculum";

export interface CurriculumPartDefinition {
  partNumber: 2 | 3;
  titleNl: string;
  shortLabelNl: string;
  headerNl: string;
  cefrLabel: string;
  phaseIds: readonly number[];
}

export const CURRICULUM_PARTS: readonly CurriculumPartDefinition[] = [
  {
    partNumber: 2,
    titleNl: "Basiscursus",
    shortLabelNl: "Basis",
    headerNl: "DEEL 2: BASISCURSUS",
    cefrLabel: "A1-B1",
    phaseIds: [1, 2, 3, 4],
  },
  {
    partNumber: 3,
    titleNl: "Verdieping",
    shortLabelNl: "Verdieping",
    headerNl: "DEEL 3: VERDIEPING",
    cefrLabel: "B1-B2",
    phaseIds: [5, 6],
  },
];

export interface CurriculumPartSummary {
  partNumber: 2 | 3;
  titleNl: string;
  shortLabelNl: string;
  headerNl: string;
  cefrLabel: string;
  phases: PhaseProgressSummary[];
  passedChapters: number;
  totalChapters: number;
  passedPhaseExams: number;
  totalPhaseExams: number;
  averageScore: number | null;
  progressRatio: number;
  isFullyPassed: boolean;
  isUnlocked: boolean;
  hasActiveTarget: boolean;
}

export interface ActiveJumpTarget {
  targetKey: string;
  labelNl: string;
}

/**
 * Groups resolved learning phases into curriculum parts (Part 2: Basiscursus, Part 3: Verdieping)
 * with milestone counts, average exam scores, and active-target detection.
 */
export function buildCurriculumParts(progress: LearningProgressSnapshot): CurriculumPartSummary[] {
  return CURRICULUM_PARTS.map((def) => {
    const phases = progress.phases.filter((p) => def.phaseIds.includes(p.phase.id));
    const totalChapters = phases.reduce((sum, p) => sum + p.totalChapters, 0);
    const passedChapters = phases.reduce((sum, p) => sum + p.passedChapters, 0);
    const totalPhaseExams = phases.length;
    const passedPhaseExams = phases.filter((p) => p.phaseExamPassed).length;

    const scores: number[] = [];
    for (const phase of phases) {
      for (const lesson of phase.lessons) {
        if (lesson.chapterState === "passed" && typeof lesson.bestExamScore === "number") {
          scores.push(lesson.bestExamScore);
        }
      }
      if (phase.phaseExamPassed && typeof phase.phaseExamBestScore === "number") {
        scores.push(phase.phaseExamBestScore);
      }
    }

    const averageScore =
      scores.length > 0
        ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)
        : null;

    const isFullyPassed =
      totalChapters > 0 &&
      passedChapters === totalChapters &&
      totalPhaseExams > 0 &&
      passedPhaseExams === totalPhaseExams;

    const isUnlocked = !progress.isScriptGateActive && phases.some((p) => p.isPhaseUnlocked);

    const hasActiveTarget = phases.some(
      (p) =>
        p.phaseExamKey === progress.activePhaseExamKey ||
        p.lessons.some((l) => l.id === progress.activeLessonId && l.chapterState !== "passed")
    );

    const totalSteps = totalChapters + totalPhaseExams;
    const completedSteps = passedChapters + passedPhaseExams;
    const progressRatio = totalSteps > 0 ? Math.min(1, completedSteps / totalSteps) : 0;

    return {
      partNumber: def.partNumber,
      titleNl: def.titleNl,
      shortLabelNl: def.shortLabelNl,
      headerNl: def.headerNl,
      cefrLabel: def.cefrLabel,
      phases,
      passedChapters,
      totalChapters,
      passedPhaseExams,
      totalPhaseExams,
      averageScore,
      progressRatio,
      isFullyPassed,
      isUnlocked,
      hasActiveTarget,
    };
  }).filter((part) => part.phases.length > 0);
}

/**
 * Formats a concise Dutch milestone subtitle for a completed part anchor card
 * short enough to fit cleanly on a single mobile line without truncation.
 */
export function buildPartMilestoneSubtitle(part: CurriculumPartSummary): string {
  if (part.averageScore !== null) {
    return `${part.passedChapters}/${part.totalChapters} hoofdstukken, gem. ${part.averageScore}%`;
  }
  return `${part.passedChapters}/${part.totalChapters} hoofdstukken, ${part.passedPhaseExams} fasetoetsen`;
}

/**
 * Builds the top header subtitle without repeating part completion badges
 * already shown by the collapsed anchor cards below.
 */
export function buildLearnPathHeaderSubtitle(
  progress: LearningProgressSnapshot,
  scriptSummary: ScriptPhaseSummary
): string {
  if (progress.isScriptGateActive) {
    return `Deel 1: ${scriptSummary.completedCount}/${scriptSummary.totalCount} lessen voor Fasetoets 1`;
  }

  const totalChapters = progress.totalChaptersCount || 24;
  return `${progress.passedChaptersCount} van ${totalChapters} hoofdstukken behaald`;
}

/**
 * Completed curriculum parts collapse by default unless they contain the active target.
 */
export function shouldCollapsePartByDefault(part: CurriculumPartSummary): boolean {
  return part.isFullyPassed && !part.hasActiveTarget;
}

/**
 * Completed phases inside an open part collapse by default unless they contain the active target.
 */
export function shouldCollapsePhaseByDefault(
  phase: PhaseProgressSummary,
  activeLessonId: string | null,
  activePhaseExamKey: string | null
): boolean {
  if (!phase.allChaptersPassed || !phase.phaseExamPassed) {
    return false;
  }
  if (activePhaseExamKey && phase.phaseExamKey === activePhaseExamKey) {
    return false;
  }
  if (
    activeLessonId &&
    phase.lessons.some((l) => l.id === activeLessonId && l.chapterState !== "passed")
  ) {
    return false;
  }
  return true;
}

/**
 * Resolves the floating jump-to-active-target pill metadata for the Learning Path.
 */
export function getActiveJumpTarget(
  progress: LearningProgressSnapshot,
  scriptSummary: ScriptPhaseSummary
): ActiveJumpTarget | null {
  if (progress.isScriptGateActive) {
    if (scriptSummary.isPhaseExamReady) {
      return {
        targetKey: scriptSummary.phaseExamKey,
        labelNl: "Naar Fasetoets 1: Het Schrift",
      };
    }
    if (scriptSummary.activeLesson) {
      return {
        targetKey: scriptSummary.activeLesson.id,
        labelNl: `Naar S${scriptSummary.activeLesson.order}: ${scriptSummary.activeLesson.dashboardTitleNl}`,
      };
    }
    return null;
  }

  if (progress.activePhaseExamKey) {
    const activePhase = progress.phases.find((p) => p.phaseExamKey === progress.activePhaseExamKey);
    if (activePhase) {
      const displayNum = getDisplayPhaseNumber(activePhase.phase.id);
      return {
        targetKey: activePhase.phaseExamKey,
        labelNl: `Naar Fasetoets ${displayNum}: ${activePhase.phase.title}`,
      };
    }
  }

  if (progress.activeLessonId) {
    for (const phase of progress.phases) {
      const lesson = phase.lessons.find((l) => l.id === progress.activeLessonId);
      if (lesson) {
        const shortTitle = getShortLessonTitle(lesson.orderIndex, lesson.titleNl);
        return {
          targetKey: lesson.id,
          labelNl: `Naar H${lesson.orderIndex}: ${shortTitle}`,
        };
      }
    }
  }

  return null;
}
