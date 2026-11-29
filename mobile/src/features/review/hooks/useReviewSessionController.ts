import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "react-native";
import * as Haptics from "expo-haptics";
import { analyticsRepository, DueReviewCard, wordRepository } from "../../../core/db/repositories";
import { LessonStep } from "../../../engine/lessonSession";
import { PhoneticTypingResult } from "../../../engine/suraytLinguistics";
import { suraytAudio } from "../../../engine/audio";
import { recordExerciseAttempt, recordLessonCompletion } from "../../../engine/tracker";
import { useAppStore } from "../../../store/useAppStore";
import { ReviewQuizSession } from "../../quiz/sessions/BaseQuizSession";
import { QuizOptionItem } from "../../quiz/components/QuizOptionList";

export type ReviewSessionMode = "due" | "early" | "struggle";

const REVIEW_BATCH_SIZE = 10;
const ROUND_COMPLETION_BONUS_XP = 15;

function buildInitialBatch(mode: ReviewSessionMode, silentMode: boolean): LessonStep[] {
  const pool = wordRepository.getDistractorPool(80);
  let cards: DueReviewCard[] = [];

  if (mode === "struggle") {
    cards = analyticsRepository.getStruggleReviewCards(REVIEW_BATCH_SIZE);
  } else if (mode === "early") {
    cards = analyticsRepository.getLearnedPracticeQueue(REVIEW_BATCH_SIZE);
  } else {
    cards = analyticsRepository.getDueReviewQueue(REVIEW_BATCH_SIZE);
  }

  return new ReviewQuizSession(cards, pool, silentMode).getSteps();
}

export function useReviewSessionController(mode: ReviewSessionMode, silentMode: boolean) {
  const [steps, setSteps] = useState<LessonStep[]>(() => buildInitialBatch(mode, silentMode));
  const [initialCardCount, setInitialCardCount] = useState<number>(() => steps.length);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [isLastCorrect, setIsLastCorrect] = useState<boolean | null>(null);
  const [feedbackNote, setFeedbackNote] = useState<string | null>(null);
  const [lastEarnedXp, setLastEarnedXp] = useState(0);
  const [latinHintRevealed, setLatinHintRevealed] = useState(false);

  const [isCompleted, setIsCompleted] = useState(false);
  const [firstTryTotal, setFirstTryTotal] = useState(0);
  const [firstTryCorrect, setFirstTryCorrect] = useState(0);
  const [sessionXp, setSessionXp] = useState(0);
  const [remainingDueCount, setRemainingDueCount] = useState(0);

  const stepStartRef = useRef<number>(0);
  const retriedWordIdsRef = useRef<Set<string>>(new Set());

  const currentStep = steps[currentIdx] ?? null;

  useEffect(() => {
    if (!currentStep || isCompleted) return;
    stepStartRef.current = Date.now();
    if (!silentMode && (currentStep.type === "audio_only" || currentStep.type === "surayt_to_nl")) {
      suraytAudio.playPronunciation(currentStep.word.id, currentStep.word.audioUrl, 1.0);
    }
  }, [currentStep, isCompleted, silentMode]);

  const startNewRound = useCallback(() => {
    const nextSteps = buildInitialBatch(mode, silentMode);
    retriedWordIdsRef.current = new Set();
    setSteps(nextSteps);
    setInitialCardCount(nextSteps.length);
    setCurrentIdx(0);
    setSelectedOptionId(null);
    setIsAnswered(false);
    setIsLastCorrect(null);
    setFeedbackNote(null);
    setLastEarnedXp(0);
    setLatinHintRevealed(false);
    setIsCompleted(false);
    setFirstTryTotal(0);
    setFirstTryCorrect(0);
    setSessionXp(0);
    setRemainingDueCount(0);
    stepStartRef.current = Date.now();
  }, [mode, silentMode]);

  const finalizeAnswer = async (isCorrect: boolean, customNote?: string | null) => {
    if (!currentStep || isAnswered) return;
    const responseTimeMs = Math.max(300, Date.now() - stepStartRef.current);
    const isRetry = Boolean(currentStep.isRetry);

    setIsAnswered(true);
    setIsLastCorrect(isCorrect);
    setFeedbackNote(customNote ?? null);

    if (!isRetry) {
      setFirstTryTotal((n) => n + 1);
      if (isCorrect) {
        setFirstTryCorrect((n) => n + 1);
      }
    }

    if (isCorrect) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      // Queue max 1 in-session retry at the end of the round
      if (!isRetry && !retriedWordIdsRef.current.has(currentStep.word.id)) {
        retriedWordIdsRef.current.add(currentStep.word.id);
        setSteps((prev) => [
          ...prev,
          {
            ...currentStep,
            stepKey: `${currentStep.stepKey}_retry`,
            isRetry: true,
          },
        ]);
      }
    }

    if (!silentMode) {
      suraytAudio.playPronunciation(currentStep.word.id, currentStep.word.audioUrl, 1.0);
    }

    try {
      const res = await recordExerciseAttempt({
        itemId: currentStep.word.id,
        skillPillar: currentStep.skillPillar,
        isCorrect,
        responseTimeMs,
        isRetry,
        immediateLevelUpModal: false,
      });
      setLastEarnedXp(res.xpEarned);
      setSessionXp((xp) => xp + res.xpEarned);
    } catch {
      setLastEarnedXp(0);
    }
  };

  const handleSelectOption = async (opt: QuizOptionItem) => {
    if (isAnswered) return;
    setSelectedOptionId(opt.id);
    await finalizeAnswer(opt.isCorrect);
  };

  const handleTypingSubmit = async (res: PhoneticTypingResult) => {
    if (isAnswered) return;
    const note =
      res.verdict === "almost" ? `Bijna exact! Officiële spelling: ${res.expectedDisplay}` : null;
    await finalizeAnswer(res.isCorrect, note);
  };

  const handleTileSubmit = async (ok: boolean) => {
    if (isAnswered) return;
    await finalizeAnswer(ok);
  };

  const handleNext = async () => {
    Haptics.selectionAsync();
    if (currentIdx + 1 < steps.length) {
      setCurrentIdx((n) => n + 1);
      setSelectedOptionId(null);
      setIsAnswered(false);
      setIsLastCorrect(null);
      setFeedbackNote(null);
      setLastEarnedXp(0);
      setLatinHintRevealed(false);
      return;
    }

    // Complete round cleanly with bonus XP and summary view (never infinite loop)
    try {
      await recordLessonCompletion(ROUND_COMPLETION_BONUS_XP);
      setSessionXp((xp) => xp + ROUND_COMPLETION_BONUS_XP);
      useAppStore.getState().triggerPendingLevelUp();
    } catch {
      // Ignore transient XP bonus errors
    }
    setRemainingDueCount(analyticsRepository.getVocabularyBreakdown().dueNowCount);
    setIsCompleted(true);
  };

  const confirmExit = (onExit: () => void) => {
    if (isCompleted || firstTryTotal === 0) {
      onExit();
      return;
    }
    Alert.alert("Oefening stoppen?", "Je beantwoorde woorden tot nu toe blijven bewaard.", [
      { text: "Doorgaan", style: "cancel" },
      { text: "Stoppen", style: "destructive", onPress: onExit },
    ]);
  };

  const accuracy = firstTryTotal > 0 ? Math.round((firstTryCorrect / firstTryTotal) * 100) : 100;

  return {
    steps,
    initialCardCount,
    currentIdx,
    currentStep,
    selectedOptionId,
    isAnswered,
    isLastCorrect,
    feedbackNote,
    lastEarnedXp,
    latinHintRevealed,
    setLatinHintRevealed,
    isCompleted,
    accuracy,
    sessionXp,
    remainingDueCount,
    handleSelectOption,
    handleTypingSubmit,
    handleTileSubmit,
    handleNext,
    startNewRound,
    confirmExit,
  };
}
