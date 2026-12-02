import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert } from "react-native";
import * as Haptics from "expo-haptics";
import {
  alphabetRepository,
  examRepository,
  studyContentRepository,
} from "../../../core/db/repositories";
import { suraytAudio } from "../../../engine/audio";
import { recordExerciseAttempt, recordLessonCompletion } from "../../../engine/tracker";
import { useAppStore } from "../../../store/useAppStore";
import {
  buildScriptReplacementQuestion,
  evaluateScriptExam,
  generateScriptPhaseExam,
  generateScriptPlacementExam,
  SCRIPT_PHASE_EXAM_KEY,
  ScriptExamAnswer,
  ScriptExamEvaluation,
  ScriptExamMode,
  ScriptExamQuestion,
} from "../engine/scriptExamEngine";
import { SCRIPT_LESSONS } from "../engine/scriptCurriculum";

const PER_QUESTION_TIMEOUT_SEC = 30;
export const MAX_SCRIPT_AUDIO_PLAYS = 2;

export function useScriptExamController(mode: ScriptExamMode) {
  const isPhaseMode = mode === "phase";
  const examKey = isPhaseMode ? SCRIPT_PHASE_EXAM_KEY : "placement_script";
  const silentMode = useAppStore((s) => s.reviewSilentMode);

  const letters = useMemo(() => alphabetRepository.getAllLetters("syriac"), []);
  const vowels = useMemo(() => alphabetRepository.getAllVowels(), []);

  const [loading, setLoading] = useState(true);
  const [needsRemediationGate, setNeedsRemediationGate] = useState(false);
  const [lockMessageNl, setLockMessageNl] = useState<string | null>(null);
  const [examTitle, setExamTitle] = useState(
    isPhaseMode ? "Fasetoets 1: Het Schrift" : "Diagnostische Plaatsingstoets"
  );

  const [questions, setQuestions] = useState<ScriptExamQuestion[]>([]);
  const [answers, setAnswers] = useState<ScriptExamAnswer[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [leaveWarnings, setLeaveWarnings] = useState(0);
  const [startedAt, setStartedAt] = useState<number>(() => Date.now());
  const [timeLimitSec, setTimeLimitSec] = useState<number>(300);
  const [remainingSec, setRemainingSec] = useState<number>(300);
  const [audioPlaysUsed, setAudioPlaysUsed] = useState(0);
  const [warningBanner, setWarningBanner] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<ScriptExamEvaluation | null>(null);
  const [abortReason, setAbortReason] = useState<string | null>(null);

  const questionStartRef = useRef<number>(0);
  const isFinishedRef = useRef(false);
  const stateRef = useRef({
    questions,
    answers,
    currentIndex,
    leaveWarnings,
    startedAt,
    timeLimitSec,
  });
  stateRef.current = {
    questions,
    answers,
    currentIndex,
    leaveWarnings,
    startedAt,
    timeLimitSec,
  };

  const persistProgress = useCallback(
    (
      nextQuestions: ScriptExamQuestion[],
      nextAnswers: ScriptExamAnswer[],
      nextIdx: number,
      nextWarnings: number,
      nextStartedAt: number,
      nextTimeLimit: number
    ) => {
      if (!isPhaseMode) return;
      examRepository.saveActiveSession({
        examKey,
        examType: "script_phase",
        questionsJson: JSON.stringify(nextQuestions),
        answersJson: JSON.stringify(nextAnswers),
        currentIndex: nextIdx,
        leaveWarnings: nextWarnings,
        startedAt: nextStartedAt,
        timeLimitSec: nextTimeLimit,
        status: "in_progress",
      });
    },
    [examKey, isPhaseMode]
  );

  const finalizeExam = useCallback(
    async (
      finalQuestions: ScriptExamQuestion[],
      finalAnswers: ScriptExamAnswer[],
      forcedFailReason?: string
    ) => {
      if (isFinishedRef.current) return;
      isFinishedRef.current = true;

      const evalResult = evaluateScriptExam(finalQuestions, finalAnswers, mode);
      const passed = forcedFailReason ? false : evalResult.passed;
      const finalEval: ScriptExamEvaluation = { ...evalResult, passed };

      setAbortReason(forcedFailReason ?? null);
      setEvaluation(finalEval);

      if (isPhaseMode) {
        const missedIds =
          finalEval.missedItemIds.length > 0
            ? finalEval.missedItemIds
            : finalQuestions.slice(0, 5).map((q) => q.itemId);

        examRepository.recordOutcome({
          examKey: SCRIPT_PHASE_EXAM_KEY,
          examType: "script_phase",
          passed,
          scorePct: finalEval.totalPct,
          missedWordIds: missedIds,
        });
      } else {
        studyContentRepository.recordAlphabetQuizScore(finalEval.totalPct);
        if (passed) {
          studyContentRepository.setScriptPhaseSkipped(true);
          examRepository.recordOutcome({
            examKey: SCRIPT_PHASE_EXAM_KEY,
            examType: "script_phase",
            passed: true,
            scorePct: finalEval.totalPct,
            missedWordIds: [],
          });
        } else if (finalEval.creditedLessonIds.length > 0) {
          for (const lessonId of finalEval.creditedLessonIds) {
            studyContentRepository.recordScriptLessonCompletion(lessonId, 80, 80);
          }
        }
      }

      for (const ans of finalAnswers) {
        try {
          await recordExerciseAttempt({
            itemId: ans.itemId,
            itemType: ans.itemType,
            skillPillar: ans.skillPillar,
            isCorrect: ans.isCorrect,
            responseTimeMs: Math.max(400, ans.responseTimeMs),
            isRetry: false,
          });
        } catch {}
      }

      if (passed) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        try {
          await recordLessonCompletion(40);
          useAppStore.getState().triggerPendingLevelUp();
        } catch {}
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    },
    [isPhaseMode, mode]
  );

  useEffect(() => {
    if (isPhaseMode) {
      const existingResult = examRepository.getResult(SCRIPT_PHASE_EXAM_KEY);
      const activeSession = examRepository.getActiveSession(SCRIPT_PHASE_EXAM_KEY);

      if (existingResult?.needsRemediation && !activeSession) {
        setNeedsRemediationGate(true);
        setLoading(false);
        return;
      }

      if (activeSession) {
        try {
          const restoredQ: ScriptExamQuestion[] = JSON.parse(activeSession.questionsJson);
          const restoredA: ScriptExamAnswer[] = JSON.parse(activeSession.answersJson);
          const elapsed = Math.floor((Date.now() - activeSession.startedAt) / 1000);
          const rem = Math.max(0, activeSession.timeLimitSec - elapsed);

          setExamTitle("Fasetoets 1: Het Schrift (hervat)");
          setQuestions(restoredQ);
          setAnswers(restoredA);
          setCurrentIndex(activeSession.currentIndex);
          setLeaveWarnings(activeSession.leaveWarnings);
          setStartedAt(activeSession.startedAt);
          setTimeLimitSec(activeSession.timeLimitSec);
          setRemainingSec(rem);
          questionStartRef.current = Date.now();
          setLoading(false);

          if (rem <= 0 || activeSession.currentIndex >= restoredQ.length) {
            finalizeExam(
              restoredQ,
              restoredA,
              rem <= 0 ? "De tijd voor deze toets is verlopen." : undefined
            );
          }
          return;
        } catch {}
      }

      const progressMap = studyContentRepository.getScriptLessonProgress();
      const completedCount = SCRIPT_LESSONS.filter(
        (l) => progressMap[l.id]?.status === "completed"
      ).length;
      const alreadyPassed = Boolean(existingResult?.passed);
      if (!alreadyPassed && completedCount < SCRIPT_LESSONS.length) {
        setLockMessageNl(
          `Rond eerst alle ${SCRIPT_LESSONS.length} schriftlessen af om Fasetoets 1 vrij te spelen.`
        );
        setLoading(false);
        return;
      }
    }

    const generated = isPhaseMode
      ? generateScriptPhaseExam(letters, vowels, { silentMode })
      : generateScriptPlacementExam(letters, vowels, { silentMode });

    const now = Date.now();
    setExamTitle(generated.titleNl);
    setQuestions(generated.questions);
    setAnswers([]);
    setCurrentIndex(0);
    setLeaveWarnings(0);
    setStartedAt(now);
    setTimeLimitSec(generated.timeLimitSec);
    setRemainingSec(generated.timeLimitSec);
    questionStartRef.current = now;

    persistProgress(generated.questions, [], 0, 0, now, generated.timeLimitSec);
    setLoading(false);
  }, [isPhaseMode, letters, vowels, silentMode, persistProgress, finalizeExam]);

  const submitAnswer = useCallback(
    (selectedOptionId: string | null, timedOut = false) => {
      if (isFinishedRef.current) return;
      const s = stateRef.current;
      const curQ = s.questions[s.currentIndex];
      if (!curQ) return;

      const isCorrect = !timedOut && selectedOptionId === curQ.correctOptionId;
      const nextAnswers: ScriptExamAnswer[] = [
        ...s.answers,
        {
          questionId: curQ.id,
          itemId: curQ.itemId,
          itemType: curQ.itemType,
          pillar: curQ.pillar,
          skillPillar: curQ.skillPillar,
          isCorrect,
          responseTimeMs: Math.max(300, Date.now() - questionStartRef.current),
          timedOut,
        },
      ];
      const nextIdx = s.currentIndex + 1;

      Haptics.selectionAsync();
      setAnswers(nextAnswers);

      if (nextIdx >= s.questions.length) {
        finalizeExam(s.questions, nextAnswers);
      } else {
        setCurrentIndex(nextIdx);
        questionStartRef.current = Date.now();
        setAudioPlaysUsed(0);
        persistProgress(
          s.questions,
          nextAnswers,
          nextIdx,
          s.leaveWarnings,
          s.startedAt,
          s.timeLimitSec
        );
      }
    },
    [finalizeExam, persistProgress]
  );

  const replaceCurrentQuestion = useCallback(
    (reasonBanner: string, nextWarnings?: number) => {
      if (isFinishedRef.current) return;
      const s = stateRef.current;
      const curQ = s.questions[s.currentIndex];
      if (!curQ) return;

      const replacement = buildScriptReplacementQuestion(curQ, s.questions, letters, vowels, {
        silentMode,
      });
      const updated = [...s.questions];
      updated[s.currentIndex] = replacement;
      setQuestions(updated);
      questionStartRef.current = Date.now();
      setAudioPlaysUsed(0);
      setWarningBanner(reasonBanner);

      persistProgress(
        updated,
        s.answers,
        s.currentIndex,
        nextWarnings ?? s.leaveWarnings,
        s.startedAt,
        s.timeLimitSec
      );
    },
    [letters, vowels, silentMode, persistProgress]
  );

  const handleBackgroundStrike = useCallback(() => {
    if (isFinishedRef.current) return;
    const s = stateRef.current;
    const nextWarnings = s.leaveWarnings + 1;
    setLeaveWarnings(nextWarnings);

    if (nextWarnings >= 2) {
      finalizeExam(
        s.questions,
        s.answers,
        "Je hebt de toets te vaak verlaten. Deze poging telt als niet gehaald."
      );
      return;
    }

    replaceCurrentQuestion(
      "Je hebt de app verlaten. Deze vraag is vervangen. Bij een tweede keer wordt de toets afgebroken.",
      nextWarnings
    );
  }, [finalizeExam, replaceCurrentQuestion]);

  const confirmAbort = useCallback(() => {
    Alert.alert(
      "Toets afbreken?",
      isPhaseMode
        ? "Als je nu stopt, telt deze poging als niet gehaald en moet je eerst je fouten oefenen voordat je opnieuw kunt starten."
        : "Als je nu stopt, wordt de plaatsingstoets afgebroken zonder vrijstelling.",
      [
        { text: "Doorgaan met toets", style: "cancel" },
        {
          text: "Afbreken",
          style: "destructive",
          onPress: () => {
            const s = stateRef.current;
            finalizeExam(s.questions, s.answers, "Je hebt de toets voortijdig afgebroken.");
          },
        },
      ]
    );
  }, [finalizeExam, isPhaseMode]);

  const isRunning =
    !loading && !needsRemediationGate && !lockMessageNl && !evaluation && questions.length > 0;

  useEffect(() => {
    if (!isRunning) return;
    const timer = setInterval(() => {
      const s = stateRef.current;
      const elapsed = Math.floor((Date.now() - s.startedAt) / 1000);
      const rem = Math.max(0, s.timeLimitSec - elapsed);
      setRemainingSec(rem);
      if (rem <= 0) {
        finalizeExam(s.questions, s.answers, "De tijd voor deze toets is verlopen.");
        return;
      }
      const qElapsedSec = Math.floor((Date.now() - questionStartRef.current) / 1000);
      if (qElapsedSec >= PER_QUESTION_TIMEOUT_SEC) {
        submitAnswer(null, true);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [isRunning, finalizeExam, submitAnswer]);

  const currentQuestion = questions[currentIndex] ?? null;

  useEffect(() => {
    if (!isRunning || !currentQuestion || silentMode) return;
    if (
      currentQuestion.type === "audio_to_serto" &&
      (currentQuestion.audioUrl || currentQuestion.audioAltUrl)
    ) {
      suraytAudio.playPronunciation(
        currentQuestion.id,
        currentQuestion.audioUrl,
        1.0,
        currentQuestion.audioAltUrl
      );
      setAudioPlaysUsed(1);
    }
  }, [isRunning, currentQuestion, silentMode]);

  const playQuestionAudio = useCallback(() => {
    if (!currentQuestion || audioPlaysUsed >= MAX_SCRIPT_AUDIO_PLAYS) return;
    if (!currentQuestion.audioUrl && !currentQuestion.audioAltUrl) return;
    setAudioPlaysUsed((prev) => prev + 1);
    suraytAudio.playPronunciation(
      currentQuestion.id,
      currentQuestion.audioUrl,
      1.0,
      currentQuestion.audioAltUrl
    );
  }, [currentQuestion, audioPlaysUsed]);

  return {
    loading,
    needsRemediationGate,
    lockMessageNl,
    examTitle,
    questions,
    currentQuestion,
    currentIndex,
    remainingSec,
    audioPlaysUsed,
    warningBanner,
    evaluation,
    abortReason,
    isRunning,
    submitAnswer,
    replaceCurrentQuestion,
    handleBackgroundStrike,
    confirmAbort,
    playQuestionAudio,
  };
}
