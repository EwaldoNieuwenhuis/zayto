import { useCallback, useEffect, useState } from "react";
import { useFocusEffect } from "expo-router";
import {
  analyticsRepository,
  examRepository,
  lessonRepository,
  VocabularyBreakdown,
  wordRepository,
} from "../../../core/db/repositories";
import { WordRow } from "../../../db/schema";
import {
  LearningProgressSnapshot,
  resolveLearningProgress,
} from "../../../engine/learningProgress";
import { syncUserStatsFromDb } from "../../../engine/tracker";

export interface DashboardSnapshot {
  progress: LearningProgressSnapshot;
  breakdown: VocabularyBreakdown;
  wordOfTheDay: WordRow | null;
}

function readDashboardSnapshot(nowMs = Date.now()): DashboardSnapshot {
  const lessons = lessonRepository.getAllWithProgress();
  const examResults = examRepository.getAllResults();
  const activeSessions = examRepository.getActiveSessionSummaries();
  const progress = resolveLearningProgress(lessons, examResults, activeSessions, nowMs);
  const breakdown = analyticsRepository.getVocabularyBreakdown(nowMs);
  const wordOfTheDay = wordRepository.getWordOfTheDay();

  return {
    progress,
    breakdown,
    wordOfTheDay,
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
