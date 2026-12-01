import { useCallback, useEffect, useRef, useState } from "react";
import * as Haptics from "expo-haptics";
import {
  examRepository,
  lessonRepository,
  LessonRoundData,
  wordRepository,
} from "../../../core/db/repositories";
import { WordRow } from "../../../db/schema";
import { buildOptionsForWord, LessonStep } from "../../../engine/lessonSession";
import { PhoneticTypingResult } from "../../../engine/suraytLinguistics";
import { suraytAudio } from "../../../engine/audio";
import {
  recordDialogueAttempt,
  recordExerciseAttempt,
  recordLessonCompletion,
  recordSpeakingPractice,
} from "../../../engine/tracker";
import { useAppStore } from "../../../store/useAppStore";
import {
  LessonQuizSession,
  RefreshQuizSession,
  RemediationQuizSession,
} from "../../quiz/sessions/BaseQuizSession";
import { QuizOptionItem } from "../../quiz/components/QuizOptionList";
import { doesLessonMatchExamKey } from "../../exam/examAccessGuard";

export function useLessonController(
  id: string | undefined,
  mode: string | undefined,
  examKey: string | undefined
) {
  const isRefreshMode = mode === "refresh";
  const isRemediationMode = mode === "remediation" && Boolean(examKey);

  const [roundData, setRoundData] = useState<LessonRoundData | null>(null);
  const [steps, setSteps] = useState<LessonStep[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [loading, setLoading] = useState(true);

  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [isLastCorrect, setIsLastCorrect] = useState<boolean | null>(null);
  const [feedbackNote, setFeedbackNote] = useState<string | null>(null);
  const [lastEarnedXp, setLastEarnedXp] = useState(0);

  const [showIntroLatin, setShowIntroLatin] = useState(false);
  const [latinHintRevealed, setLatinHintRevealed] = useState(false);

  const [totalQuizAttempts, setTotalQuizAttempts] = useState(0);
  const [correctQuizAttempts, setCorrectQuizAttempts] = useState(0);
  const [sessionXp, setSessionXp] = useState(0);
  const [isCompleted, setIsCompleted] = useState(false);

  const stepStartRef = useRef<number>(0);

  const loadRound = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    const data = lessonRepository.getRoundData(id, 4);

    if (isRemediationMode && examKey && data) {
      const examRes = examRepository.getResult(examKey);
      const missedWords = examRes?.remediationWordIds?.length
        ? wordRepository.getByIds(examRes.remediationWordIds)
        : [];
      const refreshData = lessonRepository.getRefreshWords(id, 8);
      const combined: WordRow[] = [...missedWords];
      const seenIds = new Set(combined.map((w) => w.id));
      for (const w of refreshData.words) {
        if (combined.length >= 5) break;
        if (!seenIds.has(w.id)) {
          seenIds.add(w.id);
          combined.push(w);
        }
      }
      const targetSlice = combined.slice(0, 5);
      const pool = refreshData.pool.length >= 6 ? refreshData.pool : data.distractorPool;
      const session = new RemediationQuizSession(targetSlice, pool);
      setRoundData({ ...data, batchWords: targetSlice, distractorPool: pool });
      setSteps(session.getSteps());
    } else if (isRefreshMode && data) {
      const refreshData = lessonRepository.getRefreshWords(id, 8);
      const pool = refreshData.pool.length >= 6 ? refreshData.pool : data.distractorPool;
      const session = new RefreshQuizSession(refreshData.words, pool);
      setRoundData({
        ...data,
        batchWords: refreshData.words,
        distractorPool: pool,
      });
      setSteps(session.getSteps());
    } else if (data && data.batchWords.length > 0) {
      const session = new LessonQuizSession(
        data.batchWords,
        data.distractorPool,
        data.dialogueSentences
      );
      setRoundData(data);
      setSteps(session.getSteps());
    } else {
      setRoundData(data);
      setSteps([]);
      setLoading(false);
      return;
    }

    setCurrentIdx(0);
    setSelectedOptionId(null);
    setIsAnswered(false);
    setIsLastCorrect(null);
    setFeedbackNote(null);
    setLastEarnedXp(0);
    setTotalQuizAttempts(0);
    setCorrectQuizAttempts(0);
    setSessionXp(0);
    setIsCompleted(false);
    stepStartRef.current = Date.now();
    setLoading(false);
  }, [id, isRefreshMode, isRemediationMode, examKey]);

  useEffect(() => {
    loadRound();
  }, [loadRound]);

  const currentStep = steps[currentIdx] ?? null;

  useEffect(() => {
    if (!currentStep || isCompleted) return;
    stepStartRef.current = Date.now();
    setLatinHintRevealed(false);

    if (currentStep.type === "intro") {
      setShowIntroLatin(false);
      suraytAudio.playPronunciation(currentStep.word.id, currentStep.word.audioUrl, 1.0);
      const timer = setTimeout(() => setShowIntroLatin(true), 1500);
      return () => clearTimeout(timer);
    }

    if (currentStep.type === "audio_only" || currentStep.type === "surayt_to_nl") {
      suraytAudio.playPronunciation(currentStep.word.id, currentStep.word.audioUrl, 1.0);
    } else if (currentStep.type === "dialogue_listen" && currentStep.sentence) {
      suraytAudio.playPronunciation(currentStep.sentence.id, currentStep.sentence.audioUrl, 1.0);
    }
  }, [currentStep?.stepKey, isCompleted]);

  const handlePlayAudio = (playbackRate = 1.0) => {
    if (!currentStep) return;
    if (currentStep.type === "dialogue_listen" && currentStep.sentence) {
      suraytAudio.playPronunciation(
        currentStep.sentence.id,
        currentStep.sentence.audioUrl,
        playbackRate
      );
      return;
    }
    suraytAudio.playPronunciation(currentStep.word.id, currentStep.word.audioUrl, playbackRate);
  };

  const finalizeAnswer = async (isCorrect: boolean, customNote?: string | null) => {
    if (!currentStep || !roundData) return;

    const responseTimeMs = Math.max(300, Date.now() - stepStartRef.current);
    setIsAnswered(true);
    setIsLastCorrect(isCorrect);
    setFeedbackNote(customNote ?? null);
    setTotalQuizAttempts((n) => n + 1);
    if (isCorrect) {
      setCorrectQuizAttempts((n) => n + 1);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }

    handlePlayAudio(1.0);

    if (currentStep.type !== "dialogue_listen") {
      try {
        const result = await recordExerciseAttempt({
          itemId: currentStep.word.id,
          skillPillar: currentStep.skillPillar,
          isCorrect,
          responseTimeMs,
          isRetry: currentStep.isRetry,
        });
        setLastEarnedXp(result.xpEarned);
        setSessionXp((prev) => prev + result.xpEarned);
      } catch {
        setLastEarnedXp(0);
      }
    } else {
      try {
        const xp = await recordDialogueAttempt(isCorrect);
        setLastEarnedXp(xp);
        setSessionXp((prev) => prev + xp);
      } catch {
        setLastEarnedXp(0);
      }
    }

    if (!isCorrect && currentStep.type !== "dialogue_listen") {
      const isOptionStep = currentStep.options.length > 0;
      const optMode = currentStep.type === "nl_to_surayt" ? "surayt" : "nl";
      const retryStep: LessonStep = {
        ...currentStep,
        stepKey: `${currentStep.stepKey}_retry_${Date.now()}`,
        options: isOptionStep
          ? buildOptionsForWord(
              currentStep.word,
              roundData.distractorPool,
              optMode,
              currentStep.type === "audio_only"
            )
          : [],
        isRetry: true,
      };
      setSteps((prev) => [...prev, retryStep]);
    }
  };

  const handleSelectOption = async (option: QuizOptionItem) => {
    if (!currentStep || isAnswered) return;
    setSelectedOptionId(option.id);
    await finalizeAnswer(option.isCorrect);
  };

  const handleTileSubmit = async (isCorrect: boolean) => {
    if (isAnswered) return;
    await finalizeAnswer(isCorrect);
  };

  const handleTypingSubmit = async (res: PhoneticTypingResult) => {
    if (isAnswered) return;
    const note =
      res.verdict === "almost" ? `Bijna exact! Officiële spelling: ${res.expectedDisplay}` : null;
    await finalizeAnswer(res.isCorrect, note);
  };

  const handleContinue = async () => {
    Haptics.selectionAsync();
    if (currentIdx + 1 < steps.length) {
      setCurrentIdx((prev) => prev + 1);
      setSelectedOptionId(null);
      setIsAnswered(false);
      setIsLastCorrect(null);
      setFeedbackNote(null);
      setLastEarnedXp(0);
    } else {
      setIsCompleted(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (isRemediationMode && examKey && id) {
        try {
          const allLessons = lessonRepository.getAllWithProgress();
          if (doesLessonMatchExamKey(id, examKey, allLessons)) {
            examRepository.clearRemediation(examKey);
          }
        } catch {}
      }
      try {
        await recordLessonCompletion(15);
        setSessionXp((prev) => prev + 15);
        useAppStore.getState().triggerPendingLevelUp();
      } catch {}
    }
  };

  const handleSpeakingComplete = async () => {
    try {
      const xp = await recordSpeakingPractice();
      setSessionXp((prev) => prev + xp);
    } catch {}
    await handleContinue();
  };

  const handleSkipSpeakingSession = async () => {
    const remaining = steps.filter((s, i) => i <= currentIdx || s.type !== "speak_shadow");
    setSteps(remaining);
    if (currentIdx + 1 < remaining.length) {
      setCurrentIdx((prev) => prev + 1);
      setSelectedOptionId(null);
      setIsAnswered(false);
      setIsLastCorrect(null);
      setFeedbackNote(null);
      setLastEarnedXp(0);
    } else {
      await handleContinue();
    }
  };

  return {
    isRefreshMode,
    isRemediationMode,
    roundData,
    steps,
    currentIdx,
    currentStep,
    loading,
    selectedOptionId,
    isAnswered,
    isLastCorrect,
    feedbackNote,
    lastEarnedXp,
    showIntroLatin,
    latinHintRevealed,
    setLatinHintRevealed,
    totalQuizAttempts,
    correctQuizAttempts,
    sessionXp,
    isCompleted,
    loadRound,
    handlePlayAudio,
    handleSelectOption,
    handleTileSubmit,
    handleTypingSubmit,
    handleContinue,
    handleSpeakingComplete,
    handleSkipSpeakingSession,
  };
}
