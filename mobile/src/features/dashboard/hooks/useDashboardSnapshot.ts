import { useCallback, useEffect, useState } from "react";
import { useFocusEffect } from "expo-router";
import {
  analyticsRepository,
  examRepository,
  lessonRepository,
  studyContentRepository,
  VocabularyBreakdown,
  wordRepository,
} from "../../../core/db/repositories";
import { WordRow } from "../../../db/schema";
import {
  LearningProgressSnapshot,
  resolveLearningProgress,
} from "../../../engine/learningProgress";
import { syncUserStatsFromDb } from "../../../engine/tracker";
import {
  resolveScriptPhaseSummary,
  ScriptPhaseSummary,
} from "../../alphabet/engine/scriptCurriculum";
import { SCRIPT_PHASE_EXAM_KEY } from "../../alphabet/engine/scriptExamEngine";

export interface DashboardSnapshot {
  progress: LearningProgressSnapshot;
  breakdown: VocabularyBreakdown;
  dictionaryWordCount: number;
  wordOfTheDay: WordRow | null;
  scriptPhase: ScriptPhaseSummary;
}

function readDashboardSnapshot(nowMs = Date.now()): DashboardSnapshot {
  const lessons = lessonRepository.getAllWithProgress();
  const examResults = examRepository.getAllResults();
  const activeSessions = examRepository.getActiveSessionSummaries();
  const scriptPhase = resolveScriptPhaseSummary(
    studyContentRepository.getScriptLessonProgress(),
    studyContentRepository.isScriptPhaseSkipped(),
    examResults[SCRIPT_PHASE_EXAM_KEY] ?? null
  );
  const progress = resolveLearningProgress(
    lessons,
    examResults,
    activeSessions,
    nowMs,
    scriptPhase
  );
  const breakdown = analyticsRepository.getVocabularyBreakdown(nowMs);
  const dictionaryWordCount = wordRepository.getTotalWordCount();
  const wordOfTheDay = wordRepository.getWordOfTheDay();

  return {
    progress,
    breakdown,
    dictionaryWordCount,
    wordOfTheDay,
    scriptPhase,
  };
}

/**
 * Synchronously hydrates the dashboard snapshot on initial mount and refreshes on tab focus.
 * Runs a 1-second tick only while an active exam session has remaining time so the countdown
 * transitions smoothly to the expired state at 0:00.
 */
export function useDashboardSnapshot(): DashboardSnapshot {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot>(() => readDashboardSnapshot());

  useFocusEffect(
    useCallback(() => {
      try {
        syncUserStatsFromDb();
      } catch {
        // Ignore transient sync errors on initial DB bootstrap
      }
      setSnapshot(readDashboardSnapshot());
    }, [])
  );

  const isLiveExam = snapshot.progress.primaryAction?.kind === "resume_exam";

  useEffect(() => {
    if (!isLiveExam) return;
    const timer = setInterval(() => {
      setSnapshot(readDashboardSnapshot());
    }, 1000);
    return () => clearInterval(timer);
  }, [isLiveExam]);

  return snapshot;
}
