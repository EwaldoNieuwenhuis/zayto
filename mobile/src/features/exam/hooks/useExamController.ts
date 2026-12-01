import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert } from "react-native";
import * as Haptics from "expo-haptics";
import { examRepository, lessonRepository } from "../../../core/db/repositories";
import { ExamType } from "../../../db/schema";
import {
  buildReplacementQuestion,
  evaluateExam,
  ExamAnswer,
  ExamEvaluation,
  ExamQuestion,
  generateChapterExam,
  generatePhaseExam,
} from "../../../engine/examEngine";
import { LEARNING_PHASES } from "../../../engine/learningPathMeta";
import { resolveLearningProgress } from "../../../engine/learningProgress";
import { suraytAudio } from "../../../engine/audio";
import { recordExerciseAttempt, recordLessonCompletion } from "../../../engine/tracker";
import { useAppStore } from "../../../store/useAppStore";
import { checkExamAccess, parseStrictExamKey } from "../examAccessGuard";

const PER_QUESTION_TIMEOUT_SEC = 30;
export const MAX_AUDIO_PLAYS_PER_QUESTION = 2;

function resolveTargetLessonId(examType: ExamType, targetId: string): string {
  if (examType === "chapter") return targetId;
  const phase = LEARNING_PHASES.find((p) => p.id === Number(targetId));
  return phase ? lessonRepository.getLatestLessonIdForPhase(phase.minOrder, phase.maxOrder) : "";
}

export function useExamController(examKey: string) {
  const parsed = useMemo(() => parseStrictExamKey(examKey), [examKey]);

  const [loading, setLoading] = useState(true);
  const [needsRemediationGate, setNeedsRemediationGate] = useState(false);
  const [lockMessageNl, setLockMessageNl] = useState<string | null>(null);
  const [examTitle, setExamTitle] = useState("Toets");
  const [targetLessonId, setTargetLessonId] = useState("");

  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [answers, setAnswers] = useState<ExamAnswer[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [leaveWarnings, setLeaveWarnings] = useState(0);
  const [startedAt, setStartedAt] = useState<number>(() => Date.now());
  const [timeLimitSec, setTimeLimitSec] = useState<number>(240);
  const [remainingSec, setRemainingSec] = useState<number>(240);

  const [audioPlaysUsed, setAudioPlaysUsed] = useState(0);
  const [warningBanner, setWarningBanner] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<ExamEvaluation | null>(null);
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
      nextQuestions: ExamQuestion[],
      nextAnswers: ExamAnswer[],
      nextIdx: number,
      nextWarnings: number,
      nextStartedAt: number,
      nextTimeLimit: number
    ) => {
      if (!parsed) return;
      examRepository.saveActiveSession({
        examKey,
        examType: parsed.examType,
        questionsJson: JSON.stringify(nextQuestions),
        answersJson: JSON.stringify(nextAnswers),
        currentIndex: nextIdx,
        leaveWarnings: nextWarnings,
        startedAt: nextStartedAt,
        timeLimitSec: nextTimeLimit,
        status: "in_progress",
      });
    },
    [examKey, parsed]
  );

  const finalizeExam = useCallback(
    async (
      finalQuestions: ExamQuestion[],
      finalAnswers: ExamAnswer[],
      forcedFailReason?: string
    ) => {
      if (isFinishedRef.current || !parsed) return;
      isFinishedRef.current = true;

      const evalResult = evaluateExam(finalQuestions, finalAnswers);
      const passed = forcedFailReason ? false : evalResult.passed;
      const finalEval: ExamEvaluation = { ...evalResult, passed };

      setAbortReason(forcedFailReason ?? null);
      setEvaluation(finalEval);

      examRepository.recordOutcome({
        examKey,
        examType: parsed.examType,
        passed,
        scorePct: finalEval.totalPct,
        missedWordIds:
          finalEval.missedWordIds.length > 0
            ? finalEval.missedWordIds
            : finalQuestions
                .filter((q) => q.type !== "dialogue_listen")
                .slice(0, 5)
                .map((q) => q.word.id),
      });

      for (const ans of finalAnswers) {
        const q = finalQuestions.find((item) => item.id === ans.questionId);
        if (!q || q.type === "dialogue_listen") continue;
        const skillPillar =
          q.pillar === "serto_reading"
            ? "serto_reading"
            : q.pillar === "listening"
              ? "listening"
              : "grammar_roots";
        try {
          await recordExerciseAttempt({
            itemId: q.word.id,
            skillPillar,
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
    [examKey, parsed]
  );

  useEffect(() => {
    if (!parsed) {
      setLoading(false);
      return;
    }

    const existingResult = examRepository.getResult(examKey);
    const activeSession = examRepository.getActiveSession(examKey);
    setTargetLessonId(resolveTargetLessonId(parsed.examType, parsed.targetId));

    if (existingResult?.needsRemediation && !activeSession) {
      setNeedsRemediationGate(true);
      setExamTitle(
        parsed.examType === "chapter" ? "Hoofdstuktoets" : `Fasetoets ${parsed.targetId}`
      );
      setLoading(false);
      return;
    }

    if (activeSession) {
      try {
        const restoredQ: ExamQuestion[] = JSON.parse(activeSession.questionsJson);
        const restoredA: ExamAnswer[] = JSON.parse(activeSession.answersJson);
        const elapsed = Math.floor((Date.now() - activeSession.startedAt) / 1000);
        const rem = Math.max(0, activeSession.timeLimitSec - elapsed);

        setExamTitle(
          parsed.examType === "chapter"
            ? "Hoofdstuktoets (hervat)"
            : `Fasetoets ${parsed.targetId} (hervat)`
        );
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

    const progress = resolveLearningProgress(
      lessonRepository.getAllWithProgress(),
      examRepository.getAllResults(),
      examRepository.getActiveSessionSummaries()
    );
    const access = checkExamAccess(parsed, progress);
    if (!access.allowed) {
      setLockMessageNl(access.lockMessageNl ?? "Deze toets is nog vergrendeld.");
      setLoading(false);
      return;
    }

    const generated =
      parsed.examType === "chapter"
        ? generateChapterExam(parsed.targetId, existingResult?.attempts ?? 0)
        : generatePhaseExam(Number(parsed.targetId), existingResult?.attempts ?? 0);

    if (!generated || generated.questions.length === 0) {
      setLoading(false);
      return;
    }

    const now = Date.now();
    setExamTitle(generated.title);
    setTargetLessonId(generated.targetLessonId);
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
  }, [examKey, parsed, persistProgress, finalizeExam]);

  const submitAnswer = useCallback(
    (isCorrect: boolean, timedOut = false) => {
      if (isFinishedRef.current) return;
      const s = stateRef.current;
      const curQ = s.questions[s.currentIndex];
      if (!curQ) return;

      const nextAnswers: ExamAnswer[] = [
        ...s.answers,
        {
          questionId: curQ.id,
          wordId: curQ.word.id,
          pillar: curQ.pillar,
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
      if (!parsed || isFinishedRef.current) return;
      const s = stateRef.current;
      const curQ = s.questions[s.currentIndex];
      if (!curQ) return;

      const replacement = buildReplacementQuestion(
        curQ,
        s.questions,
        parsed.examType,
        parsed.targetId
      );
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
    [parsed, persistProgress]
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
      "Als je nu stopt, telt deze poging als niet gehaald en moet je eerst je fouten oefenen voordat je opnieuw kunt starten.",
      [
        { text: "Doorgaan met toets", style: "cancel" },
        {
          text: "Afbreken",
          style: "destructive",
          onPress: () => {
            const s = stateRef.current;
            finalizeExam(s.questions, s.answers, "Toets voortijdig afgebroken.");
          },
        },
      ]
    );
  }, [finalizeExam]);

  const isActive = !loading && !needsRemediationGate && !evaluation && questions.length > 0;
  const currentQuestion = questions[currentIndex] ?? null;

  useEffect(() => {
    if (!isActive) return;
    const interval = setInterval(() => {
      if (isFinishedRef.current) return;
      const s = stateRef.current;
      const rem = Math.max(0, s.timeLimitSec - Math.floor((Date.now() - s.startedAt) / 1000));
      setRemainingSec(rem);
      if (rem <= 0) {
        finalizeExam(s.questions, s.answers, "De tijd voor deze toets is verlopen.");
        return;
      }
      if ((Date.now() - questionStartRef.current) / 1000 >= PER_QUESTION_TIMEOUT_SEC) {
        submitAnswer(false, true);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [isActive, finalizeExam, submitAnswer]);

  useEffect(() => {
    if (!isActive || !currentQuestion) return;
    setAudioPlaysUsed(0);
    if (currentQuestion.type === "audio_only" && currentQuestion.word.audioUrl) {
      setAudioPlaysUsed(1);
      suraytAudio.playPronunciation(currentQuestion.word.id, currentQuestion.word.audioUrl, 1.0);
    } else if (currentQuestion.type === "dialogue_listen" && currentQuestion.sentence?.audioUrl) {
      setAudioPlaysUsed(1);
      suraytAudio.playPronunciation(
        currentQuestion.sentence.id,
        currentQuestion.sentence.audioUrl,
        1.0
      );
    }
  }, [currentQuestion?.id, isActive]);

  const handlePlayExamAudio = () => {
    if (!currentQuestion || audioPlaysUsed >= MAX_AUDIO_PLAYS_PER_QUESTION) return;
    setAudioPlaysUsed((n) => n + 1);
    if (currentQuestion.type === "dialogue_listen" && currentQuestion.sentence) {
      suraytAudio.playPronunciation(
        currentQuestion.sentence.id,
        currentQuestion.sentence.audioUrl,
        1.0
      );
      return;
    }
    suraytAudio.playPronunciation(currentQuestion.word.id, currentQuestion.word.audioUrl, 1.0);
  };

  return {
    parsed,
    loading,
    isActive,
    needsRemediationGate,
    lockMessageNl,
    examTitle,
    targetLessonId,
    questions,
    currentIndex,
    currentQuestion,
    remainingSec,
    audioPlaysUsed,
    warningBanner,
    evaluation,
    abortReason,
    submitAnswer,
    replaceCurrentQuestion,
    handleBackgroundStrike,
    confirmAbort,
    handlePlayExamAudio,
  };
}
