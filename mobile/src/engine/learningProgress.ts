import {
  ActiveExamSessionSummary,
  ExamResultRow,
  LessonWithProgress,
} from "../core/db/repositories";
import { getShortLessonTitle, LEARNING_PHASES, LearningPhase } from "./learningPathMeta";

export interface PhaseProgressSummary {
  phase: LearningPhase;
  lessons: LessonWithProgress[];
  passedChapters: number;
  totalChapters: number;
  allChaptersPassed: boolean;
  phaseExamKey: string;
  phaseExamPassed: boolean;
  phaseExamNeedsRemediation: boolean;
  phaseExamBestScore: number | null;
  isPhaseExamReady: boolean;
}

export type LearningNextAction =
  | {
      kind: "resume_exam";
      session: ActiveExamSessionSummary;
      remainingSec: number;
      titleNl: string;
      subtitleNl: string;
      lesson?: LessonWithProgress;
      phase?: LearningPhase;
    }
  | {
      kind: "expired_exam";
      session: ActiveExamSessionSummary;
      titleNl: string;
      subtitleNl: string;
      lesson?: LessonWithProgress;
      phase?: LearningPhase;
    }
  | {
      kind: "phase_exam";
      phase: LearningPhase;
      examKey: string;
      needsRemediation: boolean;
      remediationTargetLessonId: string;
      secondaryLesson: LessonWithProgress | null;
    }
  | {
      kind: "remediate_exam";
      lesson: LessonWithProgress;
      examKey: string;
      secondaryLesson: LessonWithProgress | null;
    }
  | {
      kind: "chapter_exam";
      lesson: LessonWithProgress;
      examKey: string;
      secondaryLesson: LessonWithProgress | null;
    }
  | {
      kind: "lesson";
      lesson: LessonWithProgress;
      phase: LearningPhase | null;
    }
  | {
      kind: "completed";
      passedChapters: number;
      totalChapters: number;
      passedPhases: number;
      totalPhases: number;
      refreshLesson: LessonWithProgress | null;
    };

export interface LearningProgressSnapshot {
  phases: PhaseProgressSummary[];
  currentPhase: PhaseProgressSummary | null;
  passedChaptersCount: number;
  totalChaptersCount: number;
  passedPhasesCount: number;
  totalPhasesCount: number;
  pendingExamsCount: number;
  activeLessonId: string | null;
  activePhaseExamKey: string | null;
  primaryAction: LearningNextAction | null;
}

function findPhaseForOrder(orderIndex: number): LearningPhase | null {
  return LEARNING_PHASES.find((p) => orderIndex >= p.minOrder && orderIndex <= p.maxOrder) ?? null;
}

function getEffectiveChapterState(lesson: LessonWithProgress): LessonWithProgress["chapterState"] {
  // Defensive guard against legacy rows that might have both passed=true and needsRemediation=true
  if (lesson.examPassed || lesson.chapterState === "passed") {
    return "passed";
  }
  if (lesson.totalWords > 0 && lesson.learnedWords >= lesson.totalWords) {
    return lesson.needsRemediation ? "needs_remediation" : "ready_for_exam";
  }
  if (lesson.learnedWords > 0) {
    return "in_progress";
  }
  return "upcoming";
}

function resolveSessionMeta(
  session: ActiveExamSessionSummary,
  lessons: LessonWithProgress[]
): {
  titleNl: string;
  subtitleNl: string;
  lesson?: LessonWithProgress;
  phase?: LearningPhase;
} {
  if (session.examKey.startsWith("chapter_")) {
    const lessonId = session.examKey.slice("chapter_".length);
    const lesson = lessons.find((l) => l.id === lessonId);
    if (lesson) {
      const shortTitle = getShortLessonTitle(lesson.orderIndex, lesson.titleNl);
      return {
        titleNl: `Hoofdstuktoets · ${shortTitle}`,
        subtitleNl: `Hoofdstuk ${lesson.orderIndex} · ${lesson.cefrLevel}`,
        lesson,
      };
    }
    return {
      titleNl: "Hoofdstuktoets",
      subtitleNl: "Lopende toetspoging",
    };
  }

  if (session.examKey.startsWith("phase_")) {
    const phaseId = Number(session.examKey.slice("phase_".length));
    const phase = LEARNING_PHASES.find((p) => p.id === phaseId);
    if (phase) {
      return {
        titleNl: `Fasetoets ${phase.id} · ${phase.title}`,
        subtitleNl: `Fase ${phase.id} · ${phase.cefrLabel}`,
        phase,
      };
    }
    return {
      titleNl: `Fasetoets ${phaseId}`,
      subtitleNl: "Lopende fasetoets",
    };
  }

  return {
    titleNl: "Toets",
    subtitleNl: "Lopende toetspoging",
  };
}

function pickWeakestPassedLesson(lessons: LessonWithProgress[]): LessonWithProgress | null {
  if (lessons.length === 0) return null;
  const sorted = [...lessons].sort((a, b) => {
    const scoreA = a.bestExamScore ?? 100;
    const scoreB = b.bestExamScore ?? 100;
    if (scoreA !== scoreB) return scoreA - scoreB;
    return a.orderIndex - b.orderIndex;
  });
  return sorted[0] ?? null;
}

/**
 * Pure single-source-of-truth resolver for Zayto's learning progress and next recommended action.
 * Shared by DashboardScreen, LearnPathScreen, and ExamReportView.
 */
export function resolveLearningProgress(
  allLessons: LessonWithProgress[],
  examResults: Record<string, ExamResultRow>,
  activeSessions: ActiveExamSessionSummary[],
  nowMs = Date.now()
): LearningProgressSnapshot {
  // Exclude empty lessons (totalWords === 0) from progression & gating to prevent deadlocks
  const playableLessons = allLessons
    .filter((l) => l.totalWords > 0)
    .map((l) => ({
      ...l,
      chapterState: getEffectiveChapterState(l),
    }))
    .sort((a, b) => a.orderIndex - b.orderIndex);

  const phases: PhaseProgressSummary[] = [];
  for (const phase of LEARNING_PHASES) {
    const phaseLessons = playableLessons.filter(
      (l) => l.orderIndex >= phase.minOrder && l.orderIndex <= phase.maxOrder
    );
    if (phaseLessons.length === 0) continue;

    const passedChapters = phaseLessons.filter((l) => l.chapterState === "passed").length;
    const allChaptersPassed = passedChapters === phaseLessons.length;
    const phaseExamKey = `phase_${phase.id}`;
    const phaseExam = examResults[phaseExamKey];
    const phaseExamPassed = Boolean(phaseExam?.passed);
    const phaseExamNeedsRemediation = !phaseExamPassed && Boolean(phaseExam?.needsRemediation);
    const isPhaseExamReady = allChaptersPassed && !phaseExamPassed;

    phases.push({
      phase,
      lessons: phaseLessons,
      passedChapters,
      totalChapters: phaseLessons.length,
      allChaptersPassed,
      phaseExamKey,
      phaseExamPassed,
      phaseExamNeedsRemediation,
      phaseExamBestScore: phaseExam ? phaseExam.bestScore : null,
      isPhaseExamReady,
    });
  }

  const passedChaptersCount = playableLessons.filter((l) => l.chapterState === "passed").length;
  const totalChaptersCount = playableLessons.length;
  const passedPhasesCount = phases.filter((p) => p.phaseExamPassed).length;
  const totalPhasesCount = phases.length;

  const pendingChapterExams = playableLessons.filter(
    (l) => l.chapterState === "ready_for_exam" || l.chapterState === "needs_remediation"
  );
  const readyPhaseExams = phases.filter((p) => p.isPhaseExamReady);
  const pendingExamsCount = pendingChapterExams.length + readyPhaseExams.length;

  const secondaryLesson = playableLessons.find((l) => l.progressPercent < 100) ?? null;

  // Priority 1 & 2: In-progress exam sessions (valid remaining time vs. expired)
  let primaryAction: LearningNextAction | null = null;
  if (activeSessions.length > 0) {
    const sortedSessions = [...activeSessions].sort((a, b) => b.startedAt - a.startedAt);
    const withRemaining = sortedSessions.map((session) => {
      const elapsedSec = Math.max(0, Math.floor((nowMs - session.startedAt) / 1000));
      const remainingSec = Math.max(0, session.timeLimitSec - elapsedSec);
      return { session, remainingSec };
    });

    const liveSession = withRemaining.find((s) => s.remainingSec > 0);
    if (liveSession) {
      const meta = resolveSessionMeta(liveSession.session, playableLessons);
      primaryAction = {
        kind: "resume_exam",
        session: liveSession.session,
        remainingSec: liveSession.remainingSec,
        ...meta,
      };
    } else {
      const expired = withRemaining[0];
      const meta = resolveSessionMeta(expired.session, playableLessons);
      primaryAction = {
        kind: "expired_exam",
        session: expired.session,
        ...meta,
      };
    }
  }

  // Priority 3: Earliest unlocked, unpassed phase exam
  if (!primaryAction && readyPhaseExams.length > 0) {
    const targetPhase = readyPhaseExams[0];
    const lastLessonInPhase = targetPhase.lessons[targetPhase.lessons.length - 1];
    primaryAction = {
      kind: "phase_exam",
      phase: targetPhase.phase,
      examKey: targetPhase.phaseExamKey,
      needsRemediation: targetPhase.phaseExamNeedsRemediation,
      remediationTargetLessonId: lastLessonInPhase?.id ?? "",
      secondaryLesson,
    };
  }

  // Priority 4: Earliest chapter ready for exam or remediation
  if (!primaryAction && pendingChapterExams.length > 0) {
    const targetLesson = pendingChapterExams[0];
    const examKey = `chapter_${targetLesson.id}`;
    if (targetLesson.chapterState === "needs_remediation") {
      primaryAction = {
        kind: "remediate_exam",
        lesson: targetLesson,
        examKey,
        secondaryLesson,
      };
    } else {
      primaryAction = {
        kind: "chapter_exam",
        lesson: targetLesson,
        examKey,
        secondaryLesson,
      };
    }
  }

  // Priority 5: Earliest in-progress lesson, then earliest upcoming lesson
  if (!primaryAction && playableLessons.length > 0) {
    const nextLesson =
      playableLessons.find((l) => l.chapterState === "in_progress") ??
      playableLessons.find((l) => l.chapterState === "upcoming") ??
      null;

    if (nextLesson) {
      primaryAction = {
        kind: "lesson",
        lesson: nextLesson,
        phase: findPhaseForOrder(nextLesson.orderIndex),
      };
    }
  }

  // Priority 6: Course completed (all chapters and all phase exams passed)
  if (!primaryAction && playableLessons.length > 0) {
    primaryAction = {
      kind: "completed",
      passedChapters: passedChaptersCount,
      totalChapters: totalChaptersCount,
      passedPhases: passedPhasesCount,
      totalPhases: totalPhasesCount,
      refreshLesson: pickWeakestPassedLesson(playableLessons),
    };
  }

  // Derive activeLessonId, activePhaseExamKey, and currentPhase consistently
  let activeLessonId: string | null = null;
  let activePhaseExamKey: string | null = null;
  let targetPhaseId: number | null = null;

  if (primaryAction) {
    switch (primaryAction.kind) {
      case "resume_exam":
      case "expired_exam":
        if (primaryAction.lesson) {
          activeLessonId = primaryAction.lesson.id;
          targetPhaseId = findPhaseForOrder(primaryAction.lesson.orderIndex)?.id ?? null;
        } else if (primaryAction.phase) {
          activePhaseExamKey = primaryAction.session.examKey;
          targetPhaseId = primaryAction.phase.id;
        }
        break;
      case "phase_exam":
        activePhaseExamKey = primaryAction.examKey;
        targetPhaseId = primaryAction.phase.id;
        break;
      case "remediate_exam":
      case "chapter_exam":
      case "lesson":
        activeLessonId = primaryAction.lesson.id;
        targetPhaseId = findPhaseForOrder(primaryAction.lesson.orderIndex)?.id ?? null;
        break;
      case "completed":
        targetPhaseId = phases[phases.length - 1]?.phase.id ?? null;
        break;
    }
  }

  const currentPhase =
    (targetPhaseId !== null ? phases.find((p) => p.phase.id === targetPhaseId) : null) ??
    phases.find((p) => !p.phaseExamPassed || !p.allChaptersPassed) ??
    phases[phases.length - 1] ??
    null;

  return {
    phases,
    currentPhase,
    passedChaptersCount,
    totalChaptersCount,
    passedPhasesCount,
    totalPhasesCount,
    pendingExamsCount,
    activeLessonId,
    activePhaseExamKey,
    primaryAction,
  };
}
