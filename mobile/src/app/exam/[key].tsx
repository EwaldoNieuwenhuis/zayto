import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  AppStateStatus,
  BackHandler,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Lock,
  ShieldAlert,
  Volume2,
  X,
  XCircle,
} from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../theme/colors";
import { padSertoText } from "../../theme/typography";
import {
  ExamType,
  getActiveExamSession,
  getExamResult,
  recordExamOutcome,
  saveActiveExamSession,
} from "../../db/queries/exams";
import {
  buildReplacementQuestion,
  evaluateExam,
  ExamAnswer,
  ExamEvaluation,
  ExamQuestion,
  generateChapterExam,
  generatePhaseExam,
} from "../../engine/examEngine";
import { LEARNING_PHASES } from "../../engine/learningPathMeta";
import {
  cleanLatinDisplay,
  cleanSertoDisplay,
  PhoneticTypingResult,
} from "../../engine/suraytLinguistics";
import { suraytAudio } from "../../engine/audio";
import { recordExerciseAttempt, recordLessonCompletion } from "../../engine/tracker";
import { useAppStore } from "../../store/useAppStore";
import { DualScriptText } from "../../components/typography/DualScriptText";
import { SertoTileBuilder } from "../../components/exercises/SertoTileBuilder";
import { PhoneticTypeInput } from "../../components/exercises/PhoneticTypeInput";
import { useKeyboardHeight } from "../../hooks/useKeyboardHeight";
import { getRawSqlite } from "../../db/client";

const PER_QUESTION_TIMEOUT_SEC = 30;
const MAX_AUDIO_PLAYS_PER_QUESTION = 2;

function parseExamKey(rawKey: string): {
  examType: ExamType;
  targetId: string;
} | null {
  if (rawKey.startsWith("chapter_")) {
    return { examType: "chapter", targetId: rawKey.slice("chapter_".length) };
  }
  if (rawKey.startsWith("phase_")) {
    return { examType: "phase", targetId: rawKey.slice("phase_".length) };
  }
  return null;
}

function resolveTargetLessonId(examType: ExamType, targetId: string): string {
  if (examType === "chapter") return targetId;
  const phaseId = Number(targetId);
  const phase = LEARNING_PHASES.find((p) => p.id === phaseId);
  if (!phase) return "";
  const rawDb = getRawSqlite();
  const row = rawDb.getFirstSync<{ id: string }>(
    `SELECT id FROM lessons WHERE order_index >= ? AND order_index <= ? ORDER BY order_index DESC LIMIT 1`,
    [phase.minOrder, phase.maxOrder]
  );
  return row?.id ?? "";
}

function formatTime(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export default function ExamScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const { key } = useLocalSearchParams<{ key: string }>();
  const examKey = typeof key === "string" ? key : "";
  const parsed = useMemo(() => parseExamKey(examKey), [examKey]);

  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const initialDimsRef = useRef<{ width: number; height: number } | null>(null);
  const keyboardVisibleRef = useRef(false);
  const splitGraceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { keyboardHeightSv } = useKeyboardHeight();
  const keyboardLiftStyle = useAnimatedStyle(() => ({
    paddingBottom: keyboardHeightSv.value,
  }));

  const [loading, setLoading] = useState(true);
  const [needsRemediationGate, setNeedsRemediationGate] = useState(false);
  const [examTitle, setExamTitle] = useState("Toets");
  const [examSubtitle, setExamSubtitle] = useState("");
  const [targetLessonId, setTargetLessonId] = useState("");

  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [answers, setAnswers] = useState<ExamAnswer[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [leaveWarnings, setLeaveWarnings] = useState(0);
  const [startedAt, setStartedAt] = useState<number>(Date.now());
  const [timeLimitSec, setTimeLimitSec] = useState<number>(240);
  const [remainingSec, setRemainingSec] = useState<number>(240);

  const [audioPlaysUsed, setAudioPlaysUsed] = useState(0);
  const [warningBanner, setWarningBanner] = useState<string | null>(null);
  const [isPrivacyShielded, setIsPrivacyShielded] = useState(false);
  const [isSplitScreenBlocked, setIsSplitScreenBlocked] = useState(false);

  const [evaluation, setEvaluation] = useState<ExamEvaluation | null>(null);
  const [abortReason, setAbortReason] = useState<string | null>(null);

  const questionStartRef = useRef<number>(Date.now());
  const isFinishedRef = useRef(false);
  const splitReplacedRef = useRef(false);

  // Refs zodat AppState / timers altijd actuele state lezen
  const questionsRef = useRef(questions);
  const answersRef = useRef(answers);
  const currentIndexRef = useRef(currentIndex);
  const leaveWarningsRef = useRef(leaveWarnings);
  const startedAtRef = useRef(startedAt);
  const timeLimitSecRef = useRef(timeLimitSec);

  useEffect(() => {
    questionsRef.current = questions;
  }, [questions]);
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);
  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);
  useEffect(() => {
    leaveWarningsRef.current = leaveWarnings;
  }, [leaveWarnings]);
  useEffect(() => {
    startedAtRef.current = startedAt;
  }, [startedAt]);
  useEffect(() => {
    timeLimitSecRef.current = timeLimitSec;
  }, [timeLimitSec]);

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
      saveActiveExamSession({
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
      const finalEval: ExamEvaluation = {
        ...evalResult,
        passed,
      };

      setAbortReason(forcedFailReason ?? null);
      setEvaluation(finalEval);

      // Sla toetsresultaat permanent op (en wis actieve sessie)
      recordExamOutcome({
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

      // Werk SRS-kaarten bij voor elk beantwoord woord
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

  // 1. Initialiseer of hervat toetssessie uit SQLite
  useEffect(() => {
    if (!parsed) {
      setLoading(false);
      return;
    }

    const existingResult = getExamResult(examKey);
    const activeSession = getActiveExamSession(examKey);
    const resolvedLesson = resolveTargetLessonId(parsed.examType, parsed.targetId);
    setTargetLessonId(resolvedLesson);

    // Effort-Gated Retry: als vorige poging gezakt is en geen actieve sessie loopt
    if (existingResult?.needsRemediation && !activeSession) {
      setNeedsRemediationGate(true);
      setExamTitle(
        parsed.examType === "chapter"
          ? "Hoofdstuktoets"
          : `Fasetoets ${parsed.targetId}`
      );
      setLoading(false);
      return;
    }

    if (activeSession) {
      try {
        const restoredQuestions: ExamQuestion[] = JSON.parse(
          activeSession.questionsJson
        );
        const restoredAnswers: ExamAnswer[] = JSON.parse(
          activeSession.answersJson
        );

        const elapsed = Math.floor((Date.now() - activeSession.startedAt) / 1000);
        const rem = Math.max(0, activeSession.timeLimitSec - elapsed);

        setExamTitle(
          parsed.examType === "chapter"
            ? "Hoofdstuktoets (hervat)"
            : `Fasetoets ${parsed.targetId} (hervat)`
        );
        setQuestions(restoredQuestions);
        setAnswers(restoredAnswers);
        setCurrentIndex(activeSession.currentIndex);
        setLeaveWarnings(activeSession.leaveWarnings);
        setStartedAt(activeSession.startedAt);
        setTimeLimitSec(activeSession.timeLimitSec);
        setRemainingSec(rem);
        questionStartRef.current = Date.now();
        setLoading(false);

        if (rem <= 0 || activeSession.currentIndex >= restoredQuestions.length) {
          finalizeExam(
            restoredQuestions,
            restoredAnswers,
            rem <= 0 ? "De tijd voor deze toets is verlopen." : undefined
          );
        }
        return;
      } catch {
        // Valt terug op nieuw genereren als JSON corrupt zou zijn
      }
    }

    const attemptNumber = existingResult?.attempts ?? 0;
    const generated =
      parsed.examType === "chapter"
        ? generateChapterExam(parsed.targetId, attemptNumber)
        : generatePhaseExam(Number(parsed.targetId), attemptNumber);

    if (!generated || generated.questions.length === 0) {
      setLoading(false);
      return;
    }

    const now = Date.now();
    setExamTitle(generated.title);
    setExamSubtitle(generated.subtitle);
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

  const currentQuestion = questions[currentIndex] ?? null;

  // 2. Toetsenbord-tracking (zodat split-screen detectie geen vals alarm geeft bij typen)
  useEffect(() => {
    const showSub = Keyboard.addListener("keyboardDidShow", () => {
      keyboardVisibleRef.current = true;
      if (splitGraceTimerRef.current) {
        clearTimeout(splitGraceTimerRef.current);
        splitGraceTimerRef.current = null;
      }
    });
    const hideSub = Keyboard.addListener("keyboardDidHide", () => {
      keyboardVisibleRef.current = false;
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // 3. Split-screen / window-resize guard (direct bij breedte, 350ms grace + Keyboard.metrics bij hoogte)
  useEffect(() => {
    if (loading || needsRemediationGate || evaluation) return;
    if (!initialDimsRef.current) {
      initialDimsRef.current = { width: winWidth, height: winHeight };
      return;
    }

    const triggerSplitBlock = () => {
      setIsSplitScreenBlocked(true);
      if (
        !splitReplacedRef.current &&
        parsed &&
        questionsRef.current[currentIndexRef.current]
      ) {
        splitReplacedRef.current = true;
        const curIdx = currentIndexRef.current;
        const replacement = buildReplacementQuestion(
          questionsRef.current[curIdx],
          questionsRef.current,
          parsed.examType,
          parsed.targetId
        );
        const updated = [...questionsRef.current];
        updated[curIdx] = replacement;
        setQuestions(updated);
        persistProgress(
          updated,
          answersRef.current,
          curIdx,
          leaveWarningsRef.current,
          startedAtRef.current,
          timeLimitSecRef.current
        );
      }
    };

    const init = initialDimsRef.current;
    const widthChanged = Math.abs(winWidth - init.width) > 40;
    const syncKbHeight = Keyboard.metrics?.()?.height ?? 0;
    const kbOpen = keyboardVisibleRef.current || syncKbHeight > 0;
    const heightShrunkWithoutKeyboard =
      !kbOpen && winHeight < init.height * 0.75;

    if (splitGraceTimerRef.current) {
      clearTimeout(splitGraceTimerRef.current);
      splitGraceTimerRef.current = null;
    }

    if (widthChanged) {
      triggerSplitBlock();
    } else if (heightShrunkWithoutKeyboard) {
      // 350 ms grace-window om Android resize-voor-keyboardDidShow race condition uit te sluiten
      splitGraceTimerRef.current = setTimeout(() => {
        const kbNow =
          keyboardVisibleRef.current || (Keyboard.metrics?.()?.height ?? 0) > 0;
        if (!kbNow) {
          triggerSplitBlock();
        }
      }, 350);
    } else if (isSplitScreenBlocked) {
      setIsSplitScreenBlocked(false);
      splitReplacedRef.current = false;
      setWarningBanner("Split-screen gedetecteerd. De huidige vraag is vervangen.");
    }

    return () => {
      if (splitGraceTimerRef.current) {
        clearTimeout(splitGraceTimerRef.current);
        splitGraceTimerRef.current = null;
      }
    };
  }, [
    winWidth,
    winHeight,
    loading,
    needsRemediationGate,
    evaluation,
    isSplitScreenBlocked,
    parsed,
    persistProgress,
  ]);

  // 4. AppState Anti-Cheat Listener (privacy blur-shield + 1e keer vervangen, 2e keer afbreken)
  useEffect(() => {
    if (loading || needsRemediationGate || evaluation || !parsed) return;

    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (isFinishedRef.current) return;

      if (nextState === "inactive") {
        setIsPrivacyShielded(true);
        return;
      }

      if (nextState === "background") {
        setIsPrivacyShielded(true);
        const nextWarnings = leaveWarningsRef.current + 1;
        setLeaveWarnings(nextWarnings);
        leaveWarningsRef.current = nextWarnings;

        if (nextWarnings >= 2) {
          finalizeExam(
            questionsRef.current,
            answersRef.current,
            "Je hebt de toets te vaak verlaten. Deze poging telt als niet gehaald."
          );
          return;
        }

        // 1e keer verlaten: vervang de huidige vraag direct en sla op
        const curIdx = currentIndexRef.current;
        const curQ = questionsRef.current[curIdx];
        if (curQ) {
          const replacement = buildReplacementQuestion(
            curQ,
            questionsRef.current,
            parsed.examType,
            parsed.targetId
          );
          const updatedQuestions = [...questionsRef.current];
          updatedQuestions[curIdx] = replacement;
          setQuestions(updatedQuestions);
          questionsRef.current = updatedQuestions;
          questionStartRef.current = Date.now();
          setAudioPlaysUsed(0);

          persistProgress(
            updatedQuestions,
            answersRef.current,
            curIdx,
            nextWarnings,
            startedAtRef.current,
            timeLimitSecRef.current
          );
        }

        setWarningBanner(
          "Je hebt de app verlaten. Deze vraag is vervangen. Bij een tweede keer wordt de toets afgebroken."
        );
        return;
      }

      if (nextState === "active") {
        setIsPrivacyShielded(false);
      }
    };

    const sub = AppState.addEventListener("change", handleAppStateChange);
    return () => sub.remove();
  }, [loading, needsRemediationGate, evaluation, parsed, persistProgress, finalizeExam]);

  // 5. Rustige totale toetstimer + stille 30s per-vraag inactiviteits-timeout
  const submitAnswer = useCallback(
    (isCorrect: boolean, timedOut = false) => {
      if (isFinishedRef.current) return;
      const curIdx = currentIndexRef.current;
      const curQ = questionsRef.current[curIdx];
      if (!curQ) return;

      const responseTimeMs = Math.max(300, Date.now() - questionStartRef.current);
      const nextAnswer: ExamAnswer = {
        questionId: curQ.id,
        wordId: curQ.word.id,
        pillar: curQ.pillar,
        isCorrect,
        responseTimeMs,
        timedOut,
      };

      const nextAnswers = [...answersRef.current, nextAnswer];
      const nextIdx = curIdx + 1;

      Haptics.selectionAsync();
      setAnswers(nextAnswers);
      answersRef.current = nextAnswers;

      if (nextIdx >= questionsRef.current.length) {
        finalizeExam(questionsRef.current, nextAnswers);
      } else {
        setCurrentIndex(nextIdx);
        currentIndexRef.current = nextIdx;
        questionStartRef.current = Date.now();
        setAudioPlaysUsed(0);
        persistProgress(
          questionsRef.current,
          nextAnswers,
          nextIdx,
          leaveWarningsRef.current,
          startedAtRef.current,
          timeLimitSecRef.current
        );
      }
    },
    [finalizeExam, persistProgress]
  );

  useEffect(() => {
    if (loading || needsRemediationGate || evaluation || questions.length === 0) {
      return;
    }
    const interval = setInterval(() => {
      if (isFinishedRef.current) return;
      const elapsedTotal = Math.floor((Date.now() - startedAtRef.current) / 1000);
      const rem = Math.max(0, timeLimitSecRef.current - elapsedTotal);
      setRemainingSec(rem);

      if (rem <= 0) {
        finalizeExam(
          questionsRef.current,
          answersRef.current,
          "De tijd voor deze toets is verlopen."
        );
        return;
      }

      // Stille 30s per-vraag inactiviteits-timeout
      const qElapsed = (Date.now() - questionStartRef.current) / 1000;
      if (qElapsed >= PER_QUESTION_TIMEOUT_SEC) {
        submitAnswer(false, true);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [
    loading,
    needsRemediationGate,
    evaluation,
    questions.length,
    finalizeExam,
    submitAnswer,
  ]);

  // 6. Auto-play audio bij luistervragen (telt als 1 van de 2 afspeelbeurten)
  useEffect(() => {
    if (!currentQuestion || loading || needsRemediationGate || evaluation) return;
    setAudioPlaysUsed(0);

    if (currentQuestion.type === "audio_only" && currentQuestion.word.audioUrl) {
      setAudioPlaysUsed(1);
      suraytAudio.playPronunciation(
        currentQuestion.word.id,
        currentQuestion.word.audioUrl,
        1.0
      );
    } else if (
      currentQuestion.type === "dialogue_listen" &&
      currentQuestion.sentence?.audioUrl
    ) {
      setAudioPlaysUsed(1);
      suraytAudio.playPronunciation(
        currentQuestion.sentence.id,
        currentQuestion.sentence.audioUrl,
        1.0
      );
    }
  }, [currentQuestion?.id, loading, needsRemediationGate, evaluation]);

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
    suraytAudio.playPronunciation(
      currentQuestion.word.id,
      currentQuestion.word.audioUrl,
      1.0
    );
  };

  // 7. Android BackHandler lock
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
            finalizeExam(
              questionsRef.current,
              answersRef.current,
              "Toets voortijdig afgebroken."
            );
          },
        },
      ]
    );
  }, [finalizeExam]);

  useEffect(() => {
    if (loading || needsRemediationGate || evaluation) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      confirmAbort();
      return true;
    });
    return () => sub.remove();
  }, [loading, needsRemediationGate, evaluation, confirmAbort]);

  const handleTypingSubmit = (res: PhoneticTypingResult) => {
    submitAnswer(res.isCorrect);
  };

  const openRemediation = () => {
    const target = targetLessonId || parsed?.targetId || "";
    router.replace(
      `/lesson/${target}?mode=remediation&examKey=${encodeURIComponent(examKey)}` as any
    );
  };

  // --- LOADING ---
  if (loading) {
    return (
      <SafeAreaView style={[styles.centerScreen, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </SafeAreaView>
    );
  }

  // --- EFFORT-GATED REMEDIATION GATE ---
  if (needsRemediationGate) {
    return (
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: theme.background }]}
        edges={["top", "bottom"]}
      >
        <View style={styles.gateWrapper}>
          <View style={[styles.gateIcon, { backgroundColor: theme.primarySoft }]}>
            <Lock size={32} color={theme.primary} />
          </View>
          <Text style={[styles.gateTitle, { color: theme.textPrimary }]}>
            Eerst even je fouten oefenen
          </Text>
          <Text style={[styles.gateBody, { color: theme.textSecondary }]}>
            Je vorige poging voor {examTitle} was nog niet gehaald. Rond eerst een
            korte gerichte oefensessie van 5 vragen af om de toets weer vrij te spelen.
          </Text>

          <Pressable
            onPress={openRemediation}
            style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
          >
            <Text style={styles.primaryBtnText}>Oefen mijn fouten (5 vragen)</Text>
            <ArrowRight size={18} color="#FFFFFF" />
          </Pressable>

          <Pressable
            onPress={() => router.back()}
            style={[
              styles.secondaryBtn,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.secondaryBtnText, { color: theme.textPrimary }]}>
              Terug naar Leerpad
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // --- DIAGNOSTISCH EINDRAPPORT ---
  if (evaluation) {
    return (
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: theme.background }]}
        edges={["top", "bottom"]}
      >
        <ScrollView
          contentContainerStyle={styles.reportScroll}
          showsVerticalScrollIndicator={false}
        >
          <View
            style={[
              styles.reportIconWrap,
              {
                backgroundColor: evaluation.passed
                  ? theme.oliveSoft
                  : theme.primarySoft,
              },
            ]}
          >
            {evaluation.passed ? (
              <Award size={40} color={theme.olive} />
            ) : (
              <ShieldAlert size={40} color={theme.primary} />
            )}
          </View>

          <Text style={[styles.reportTitle, { color: theme.textPrimary }]}>
            {evaluation.passed ? "Toets gehaald!" : "Nog niet gehaald"}
          </Text>
          <Text style={[styles.reportSub, { color: theme.textSecondary }]}>
            {examTitle} · {evaluation.totalCorrect}/{evaluation.totalQuestions} goed (
            {evaluation.totalPct}%)
          </Text>

          {abortReason && (
            <View
              style={[
                styles.reasonBox,
                { backgroundColor: theme.primarySoft, borderColor: theme.error },
              ]}
            >
              <AlertTriangle size={16} color={theme.error} />
              <Text style={[styles.reasonText, { color: theme.error }]}>
                {abortReason}
              </Text>
            </View>
          )}

          {/* Per-pijler scorekaart (Conjunctieve beoordeling) */}
          <View
            style={[
              styles.pillarCard,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
              SCORE PER VAARDIGHEID (MIN. 60% PER PIJLER, 80% TOTAAL)
            </Text>
            {evaluation.pillarScores.map((p) => (
              <View key={p.pillar} style={styles.pillarRow}>
                <View style={styles.pillarHeader}>
                  <Text style={[styles.pillarName, { color: theme.textPrimary }]}>
                    {p.label}
                  </Text>
                  <View style={styles.pillarRight}>
                    <Text
                      style={[
                        styles.pillarPct,
                        { color: p.passed ? theme.olive : theme.error },
                      ]}
                    >
                      {p.total > 0 ? `${p.pct}% (${p.correct}/${p.total})` : "—"}
                    </Text>
                    {p.passed ? (
                      <CheckCircle2 size={16} color={theme.olive} />
                    ) : (
                      <XCircle size={16} color={theme.error} />
                    )}
                  </View>
                </View>
                <View style={[styles.pillarTrack, { backgroundColor: theme.surface }]}>
                  <View
                    style={[
                      styles.pillarFill,
                      {
                        width: `${Math.max(4, p.pct)}%`,
                        backgroundColor: p.passed ? theme.olive : theme.error,
                      },
                    ]}
                  />
                </View>
              </View>
            ))}
          </View>

          {/* Gemiste woorden overzicht */}
          {evaluation.missedQuestions.length > 0 && (
            <View
              style={[
                styles.missedCard,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
                AANDACHTSPUNTEN ({evaluation.missedQuestions.length})
              </Text>
              {evaluation.missedQuestions.map((q) => (
                <View
                  key={q.id}
                  style={[styles.missedRow, { borderBottomColor: theme.border }]}
                >
                  {q.type === "dialogue_listen" && q.sentence ? (
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.missedNl, { color: theme.textPrimary }]}>
                        {q.sentence.translationNl}
                      </Text>
                      <Text style={[styles.missedLat, { color: theme.textSecondary }]}>
                        {cleanLatinDisplay(q.sentence.suraytLat)}
                      </Text>
                    </View>
                  ) : (
                    <>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.missedNl, { color: theme.textPrimary }]}>
                          {q.word.translationNl}
                        </Text>
                        <Text style={[styles.missedLat, { color: theme.textSecondary }]}>
                          {cleanLatinDisplay(q.word.suraytLat)}
                        </Text>
                      </View>
                      <Text style={[styles.missedSerto, { color: theme.textPrimary }]}>
                        {padSertoText(cleanSertoDisplay(q.word.suraytSerto))}
                      </Text>
                    </>
                  )}
                </View>
              ))}
            </View>
          )}

          {/* Actieknoppen */}
          <View style={styles.reportActions}>
            {!evaluation.passed && (
              <Pressable
                onPress={openRemediation}
                style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
              >
                <Text style={styles.primaryBtnText}>
                  Oefen mijn fouten (5 vragen)
                </Text>
                <ArrowRight size={18} color="#FFFFFF" />
              </Pressable>
            )}

            <Pressable
              onPress={() => router.back()}
              style={[
                evaluation.passed ? styles.primaryBtn : styles.secondaryBtn,
                evaluation.passed
                  ? { backgroundColor: theme.olive }
                  : {
                      backgroundColor: theme.surfaceElevated,
                      borderColor: theme.border,
                    },
              ]}
            >
              <Text
                style={[
                  evaluation.passed
                    ? styles.primaryBtnText
                    : styles.secondaryBtnText,
                  !evaluation.passed && { color: theme.textPrimary },
                ]}
              >
                Terug naar Leerpad
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (!currentQuestion) {
    return (
      <SafeAreaView style={[styles.centerScreen, { backgroundColor: theme.background }]}>
        <Text style={[styles.gateTitle, { color: theme.textPrimary }]}>
          Kon deze toets niet laden.
        </Text>
        <Pressable
          onPress={() => router.back()}
          style={[styles.primaryBtn, { backgroundColor: theme.primary, marginTop: 16 }]}
        >
          <Text style={styles.primaryBtnText}>Terug</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const progressPct = Math.round(((currentIndex + 1) / questions.length) * 100);
  const playsLeft = Math.max(0, MAX_AUDIO_PLAYS_PER_QUESTION - audioPlaysUsed);

  const getPromptLabel = () => {
    switch (currentQuestion.type) {
      case "serto_only_to_nl":
        return "Lees het Serto en kies de vertaling";
      case "audio_only":
        return "Luister goed en kies de vertaling";
      case "dialogue_listen":
        return "Dialoog · Wat hoor je?";
      case "nl_to_surayt_type":
        return "Typ het Surayt-woord";
      case "serto_tile_build":
        return "Bouw het woord in Serto";
    }
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.background }]}
      edges={["top", "bottom"]}
    >
      <Animated.View style={[styles.container, keyboardLiftStyle]}>
        {/* Topbar: Sluiten + Voortgang + Rustige Timer */}
        <View style={styles.topBar}>
          <Pressable onPress={confirmAbort} hitSlop={10} style={styles.closeBtn}>
            <X size={22} color={theme.textSecondary} />
          </Pressable>

          <View style={[styles.progressTrack, { backgroundColor: theme.surface }]}>
            <View
              style={[
                styles.progressFill,
                { width: `${Math.max(4, progressPct)}%`, backgroundColor: theme.primary },
              ]}
            />
          </View>

          <View
            style={[
              styles.timerPill,
              {
                backgroundColor:
                  remainingSec <= 30 ? theme.primarySoft : theme.surface,
              },
            ]}
          >
            <Clock
              size={14}
              color={remainingSec <= 30 ? theme.error : theme.textSecondary}
            />
            <Text
              selectable={false}
              style={[
                styles.timerText,
                { color: remainingSec <= 30 ? theme.error : theme.textSecondary },
              ]}
            >
              {formatTime(remainingSec)}
            </Text>
          </View>
        </View>

        {/* Subtitel + Vraagnummer */}
        <View style={styles.metaRow}>
          <Text
            selectable={false}
            style={[styles.metaTitle, { color: theme.textMuted }]}
            numberOfLines={1}
          >
            {examTitle}
          </Text>
          <Text selectable={false} style={[styles.metaCount, { color: theme.textMuted }]}>
            {currentIndex + 1} / {questions.length}
          </Text>
        </View>

        {warningBanner && (
          <View
            style={[
              styles.warningBanner,
              { backgroundColor: theme.primarySoft, borderColor: theme.error },
            ]}
          >
            <AlertTriangle size={16} color={theme.error} />
            <Text
              selectable={false}
              style={[styles.warningText, { color: theme.error }]}
            >
              {warningBanner}
            </Text>
          </View>
        )}

        <ScrollView
          contentContainerStyle={styles.stageContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Text
            selectable={false}
            style={[styles.promptLabel, { color: theme.textSecondary }]}
          >
            {getPromptLabel()}
          </Text>

          {/* 1. Puur Serto lezen (Zero-Hint: geen Latijn, geen audio) */}
          {currentQuestion.type === "serto_only_to_nl" && (
            <View
              style={[
                styles.stimulusCard,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <DualScriptText
                serto={currentQuestion.word.suraytSerto}
                forceMode="serto_only"
                variant="hero"
                bold
                align="center"
              />
            </View>
          )}

          {/* 2. Puur luisteren / Dialoog (Zero-Hint: geen 0.75x, max 2 afspeelbeurten) */}
          {(currentQuestion.type === "audio_only" ||
            currentQuestion.type === "dialogue_listen") && (
            <View
              style={[
                styles.stimulusCard,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <Pressable
                disabled={playsLeft <= 0}
                onPress={handlePlayExamAudio}
                style={({ pressed }) => [
                  styles.bigListenBtn,
                  {
                    backgroundColor:
                      playsLeft > 0 ? theme.primary : theme.surface,
                    borderWidth: playsLeft > 0 ? 0 : 1,
                    borderColor: theme.border,
                    transform: [{ scale: pressed && playsLeft > 0 ? 0.95 : 1 }],
                  },
                ]}
              >
                <Volume2
                  size={34}
                  color={playsLeft > 0 ? "#FFFFFF" : theme.textMuted}
                />
              </Pressable>

              <Text
                selectable={false}
                style={[styles.playsLeftText, { color: theme.textMuted }]}
              >
                {playsLeft > 0
                  ? `Nog ${playsLeft}x beluisteren`
                  : "Maximum aantal keer afgespeeld"}
              </Text>
            </View>
          )}

          {/* 3. Meerkeuze-opties (geen tussentijdse onthulling) */}
          {currentQuestion.options.length > 0 && (
            <View style={styles.optionsList}>
              {currentQuestion.options.map((opt) => (
                <Pressable
                  key={opt.id}
                  onPress={() => submitAnswer(opt.isCorrect)}
                  style={({ pressed }) => [
                    styles.optionBtn,
                    {
                      backgroundColor: theme.surfaceElevated,
                      borderColor: theme.border,
                      opacity: pressed ? 0.82 : 1,
                    },
                  ]}
                >
                  <Text
                    selectable={false}
                    style={[styles.optionText, { color: theme.textPrimary }]}
                  >
                    {opt.labelPrimary}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}

          {/* 4. Open Productie: Fonetisch Typen */}
          {currentQuestion.type === "nl_to_surayt_type" && (
            <PhoneticTypeInput
              key={currentQuestion.id}
              word={currentQuestion.word}
              disabled={false}
              examMode
              keepKeyboardOpen={
                questions[currentIndex + 1]?.type === "nl_to_surayt_type"
              }
              onSubmit={handleTypingSubmit}
            />
          )}

          {/* 5. Open Productie: Serto-tegelbouwer met 2 extra afleidertegels */}
          {currentQuestion.type === "serto_tile_build" && (
            <SertoTileBuilder
              key={currentQuestion.id}
              word={currentQuestion.word}
              disabled={false}
              examMode
              extraDistractorTiles={currentQuestion.extraDistractorTiles}
              onSubmit={(ok) => submitAnswer(ok)}
            />
          )}
        </ScrollView>
      </Animated.View>

      {/* Privacy Blur-Shield bij App Switcher (inactive) */}
      {isPrivacyShielded && (
        <View style={[styles.shieldOverlay, { backgroundColor: theme.background }]}>
          <Lock size={36} color={theme.primary} />
          <Text style={[styles.shieldTitle, { color: theme.textPrimary }]}>
            Toets gepauzeerd
          </Text>
        </View>
      )}

      {/* Split-screen blokkade */}
      {isSplitScreenBlocked && (
        <View style={[styles.shieldOverlay, { backgroundColor: theme.background }]}>
          <ShieldAlert size={38} color={theme.error} />
          <Text style={[styles.shieldTitle, { color: theme.textPrimary }]}>
            Sluit split-screen om verder te gaan
          </Text>
          <Text style={[styles.shieldSub, { color: theme.textSecondary }]}>
            Tijdens een toets moet Šlomo Surayt op volledig scherm openstaan.
          </Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  centerScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  container: { flex: 1, width: "100%", maxWidth: 640, alignSelf: "center" },

  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 6,
    gap: 12,
  },
  closeBtn: { padding: 4 },
  progressTrack: {
    flex: 1,
    height: 8,
    borderRadius: 999,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
  },
  timerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  timerText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 13,
  },

  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  metaTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
    flex: 1,
    paddingRight: 10,
  },
  metaCount: {
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
  },

  warningBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 18,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  warningText: {
    fontFamily: "NotoSans-Regular",
    fontSize: 12,
    flex: 1,
    lineHeight: 17,
  },

  stageContent: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 32,
  },
  promptLabel: {
    fontFamily: "NotoSans-Bold",
    fontSize: 14,
    textAlign: "center",
    marginBottom: 18,
  },
  stimulusCard: {
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: "center",
    marginBottom: 20,
  },
  bigListenBtn: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: "center",
    justifyContent: "center",
  },
  playsLeftText: {
    fontFamily: "NotoSans-Regular",
    fontSize: 12,
    marginTop: 12,
  },
  optionsList: {
    gap: 10,
  },
  optionBtn: {
    borderRadius: 15,
    borderWidth: 1.2,
    paddingVertical: 16,
    paddingHorizontal: 18,
    alignItems: "center",
  },
  optionText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 16,
    textAlign: "center",
  },

  /* Gate Screen */
  gateWrapper: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 26,
    maxWidth: 480,
    alignSelf: "center",
    width: "100%",
  },
  gateIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  gateTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 22,
    textAlign: "center",
    marginBottom: 10,
  },
  gateBody: {
    fontFamily: "NotoSans-Regular",
    fontSize: 15,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 26,
  },

  /* Report Screen */
  reportScroll: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 40,
    alignItems: "center",
  },
  reportIconWrap: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  reportTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 24,
    textAlign: "center",
  },
  reportSub: {
    fontFamily: "NotoSans-Regular",
    fontSize: 14,
    marginTop: 4,
    marginBottom: 18,
    textAlign: "center",
  },
  reasonBox: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
  },
  reasonText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 13,
    flex: 1,
  },
  pillarCard: {
    width: "100%",
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
  },
  sectionLabel: {
    fontFamily: "NotoSans-Bold",
    fontSize: 11,
    letterSpacing: 0.8,
    marginBottom: 12,
  },
  pillarRow: {
    marginBottom: 12,
  },
  pillarHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  pillarName: {
    fontFamily: "NotoSans-Bold",
    fontSize: 14,
  },
  pillarRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pillarPct: {
    fontFamily: "NotoSans-Bold",
    fontSize: 13,
  },
  pillarTrack: {
    height: 6,
    borderRadius: 999,
    overflow: "hidden",
  },
  pillarFill: {
    height: "100%",
    borderRadius: 999,
  },

  missedCard: {
    width: "100%",
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },
  missedRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  missedNl: {
    fontFamily: "NotoSans-Bold",
    fontSize: 14,
  },
  missedLat: {
    fontFamily: "NotoSans-Regular",
    fontSize: 13,
    marginTop: 2,
  },
  missedSerto: {
    fontFamily: "NotoSansSyriacWestern-Regular",
    fontSize: 24,
    lineHeight: 40,
    writingDirection: "rtl",
    includeFontPadding: true,
    paddingHorizontal: 8,
    flexShrink: 0,
  },

  reportActions: {
    width: "100%",
    gap: 10,
  },
  primaryBtn: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 15,
    borderRadius: 14,
  },
  primaryBtnText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 15,
    color: "#FFFFFF",
  },
  secondaryBtn: {
    width: "100%",
    borderWidth: 1,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
  },
  secondaryBtnText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 15,
  },

  /* Overlays */
  shieldOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
    zIndex: 99,
  },
  shieldTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 20,
    marginTop: 14,
    textAlign: "center",
  },
  shieldSub: {
    fontFamily: "NotoSans-Regular",
    fontSize: 14,
    marginTop: 8,
    textAlign: "center",
    lineHeight: 20,
  },
});
