import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  RotateCcw,
  Sparkles,
  Turtle,
  Volume2,
  X,
  XCircle,
} from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../theme/colors";
import { containsSyriacScript, padSertoText } from "../../theme/typography";
import {
  getLessonRoundData,
  getRefreshWordsForLesson,
  LessonRoundData,
} from "../../db/queries/lessons";
import {
  clearExamRemediation,
  getExamResult,
  getWordsByIds,
} from "../../db/queries/exams";
import {
  buildLessonSteps,
  buildOptionsForWord,
  LessonOption,
  LessonStep,
  LessonStepType,
} from "../../engine/lessonSession";
import {
  cleanSertoDisplay,
  PhoneticTypingResult,
  splitSertoGraphemes,
} from "../../engine/suraytLinguistics";
import { WordRow } from "../../db/schema";
import { suraytAudio } from "../../engine/audio";
import {
  recordDialogueAttempt,
  recordExerciseAttempt,
  recordLessonCompletion,
  recordSpeakingPractice,
} from "../../engine/tracker";
import { useAppStore } from "../../store/useAppStore";
import { DualScriptText } from "../../components/typography/DualScriptText";
import { SertoTileBuilder } from "../../components/exercises/SertoTileBuilder";
import { PhoneticTypeInput } from "../../components/exercises/PhoneticTypeInput";
import { SpeakShadowStep } from "../../components/exercises/SpeakShadowStep";
import { useKeyboardHeight } from "../../hooks/useKeyboardHeight";

function buildQuizOnlySteps(
  targetWords: WordRow[],
  distractorPool: WordRow[]
): LessonStep[] {
  return targetWords.map((word, idx) => {
    const graphemes = splitSertoGraphemes(word.suraytSerto);
    const cycle: LessonStepType[] = [
      word.audioUrl ? "audio_only" : "serto_only_to_nl",
      "serto_only_to_nl",
      graphemes.length >= 2 && graphemes.length <= 9
        ? "serto_tile_build"
        : "nl_to_surayt_type",
      "nl_to_surayt_type",
    ];
    const type = cycle[idx % cycle.length];
    if (type === "serto_tile_build" || type === "nl_to_surayt_type") {
      return {
        stepKey: `quiz_${idx}_${type}_${word.id}`,
        type,
        word,
        options: [],
        skillPillar: "grammar_roots",
        repetitions: 1,
      };
    }
    const isAudio = type === "audio_only";
    return {
      stepKey: `quiz_${idx}_${type}_${word.id}`,
      type,
      word,
      options: buildOptionsForWord(word, distractorPool, "nl", isAudio),
      skillPillar: isAudio ? "listening" : "serto_reading",
      repetitions: 1,
    };
  });
}

export default function InteractiveLessonScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const { id, mode, examKey } = useLocalSearchParams<{
    id: string;
    mode?: string;
    examKey?: string;
  }>();
  const isRefreshMode = mode === "refresh";
  const isRemediationMode = mode === "remediation" && Boolean(examKey);

  const { keyboardHeightSv } = useKeyboardHeight();
  const keyboardLiftStyle = useAnimatedStyle(() => ({
    paddingBottom: keyboardHeightSv.value,
  }));

  const [roundData, setRoundData] = useState<LessonRoundData | null>(null);
  const [steps, setSteps] = useState<LessonStep[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [loading, setLoading] = useState(true);

  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [isLastCorrect, setIsLastCorrect] = useState<boolean | null>(null);
  const [feedbackNote, setFeedbackNote] = useState<string | null>(null);
  const [lastEarnedXp, setLastEarnedXp] = useState(0);

  // Audio-eerst intro: Latijn fadet pas na 1.5s in (voorkomt Orthographic Interference)
  const [showIntroLatin, setShowIntroLatin] = useState(false);
  // Fading Scaffolding hint toggle bij rep === 2
  const [latinHintRevealed, setLatinHintRevealed] = useState(false);

  const [totalQuizAttempts, setTotalQuizAttempts] = useState(0);
  const [correctQuizAttempts, setCorrectQuizAttempts] = useState(0);
  const [sessionXp, setSessionXp] = useState(0);
  const [isCompleted, setIsCompleted] = useState(false);

  const stepStartRef = useRef<number>(Date.now());

  const loadRound = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    const data = await getLessonRoundData(id, 4);

    if (isRemediationMode && examKey && data) {
      const examRes = getExamResult(examKey);
      const missedWords = examRes?.remediationWordIds?.length
        ? getWordsByIds(examRes.remediationWordIds)
        : [];
      const refreshData = getRefreshWordsForLesson(id, 8);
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
      const builtSteps = buildQuizOnlySteps(targetSlice, pool);
      setRoundData({ ...data, batchWords: targetSlice, distractorPool: pool });
      setSteps(builtSteps);
    } else if (isRefreshMode && data) {
      const refreshData = getRefreshWordsForLesson(id, 8);
      const pool = refreshData.pool.length >= 6 ? refreshData.pool : data.distractorPool;
      const builtSteps = buildQuizOnlySteps(refreshData.words, pool);
      setRoundData({ ...data, batchWords: refreshData.words, distractorPool: pool });
      setSteps(builtSteps);
    } else if (data && data.batchWords.length > 0) {
      const builtSteps = buildLessonSteps(
        data.batchWords,
        data.distractorPool,
        data.dialogueSentences
      );
      setRoundData(data);
      setSteps(builtSteps);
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

  // Auto-play audio en 1.5s audio-eerst vertraging op intro
  useEffect(() => {
    if (!currentStep || isCompleted) return;
    stepStartRef.current = Date.now();
    setLatinHintRevealed(false);

    if (currentStep.type === "intro") {
      setShowIntroLatin(false);
      suraytAudio.playPronunciation(
        currentStep.word.id,
        currentStep.word.audioUrl,
        1.0
      );
      const timer = setTimeout(() => setShowIntroLatin(true), 1500);
      return () => clearTimeout(timer);
    }

    if (currentStep.type === "audio_only" || currentStep.type === "surayt_to_nl") {
      suraytAudio.playPronunciation(
        currentStep.word.id,
        currentStep.word.audioUrl,
        1.0
      );
    } else if (currentStep.type === "dialogue_listen" && currentStep.sentence) {
      suraytAudio.playPronunciation(
        currentStep.sentence.id,
        currentStep.sentence.audioUrl,
        1.0
      );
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
    suraytAudio.playPronunciation(
      currentStep.word.id,
      currentStep.word.audioUrl,
      playbackRate
    );
  };

  const finalizeAnswer = async (
    isCorrect: boolean,
    customNote?: string | null
  ) => {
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

    // Speel audio ter versterking
    handlePlayAudio(1.0);

    // Sla SRS-poging of dialoog-XP permanent op in SQLite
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
      } catch (err) {
        console.warn("Kon SRS poging niet opslaan:", err);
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

    // Fout? Plan opnieuw achteraan de sessie in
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

  const handleSelectOption = async (option: LessonOption) => {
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
      res.verdict === "almost"
        ? `Bijna exact! Officiële spelling: ${res.expectedDisplay}`
        : null;
    await finalizeAnswer(res.isCorrect, note);
  };

  const handleSpeakingComplete = async () => {
    try {
      const xp = await recordSpeakingPractice();
      setSessionXp((prev) => prev + xp);
    } catch {}
    await handleContinue();
  };

  const handleSkipSpeakingSession = async () => {
    // Verwijder alle resterende speak_shadow stappen uit deze sessie en ga direct door
    const remaining = steps.filter(
      (s, i) => i <= currentIdx || s.type !== "speak_shadow"
    );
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
      if (isRemediationMode && examKey) {
        try {
          clearExamRemediation(examKey);
        } catch {}
      }
      try {
        await recordLessonCompletion(15);
        setSessionXp((prev) => prev + 15);
        useAppStore.getState().triggerPendingLevelUp();
      } catch (err) {
        console.warn("Kon les-voltooiing niet opslaan:", err);
      }
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.centerScreen, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </SafeAreaView>
    );
  }

  if (!roundData || steps.length === 0) {
    return (
      <SafeAreaView style={[styles.centerScreen, { backgroundColor: theme.background }]}>
        <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
          Geen woorden gevonden voor deze les.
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

  if (isCompleted) {
    const accuracy =
      totalQuizAttempts > 0
        ? Math.round((correctQuizAttempts / totalQuizAttempts) * 100)
        : 100;

    return (
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: theme.background }]}
        edges={["top", "bottom"]}
      >
        <View style={styles.completeWrapper}>
          <View style={[styles.completeBadge, { backgroundColor: theme.oliveSoft }]}>
            <Sparkles size={38} color={theme.olive} />
          </View>

          <Text style={[styles.completeTitle, { color: theme.textPrimary }]}>
            {isRemediationMode
              ? "Fouten geoefend!"
              : isRefreshMode
              ? "Opfrisronde voltooid!"
              : "Ronde voltooid!"}
          </Text>
          <Text style={[styles.completeSub, { color: theme.textSecondary }]}>
            {isRemediationMode
              ? "Je toets is weer vrijgespeeld."
              : isRefreshMode
              ? `${roundData.lesson.titleNl} · Snel opfrissen`
              : `${roundData.lesson.titleNl} · Ronde ${roundData.roundNumber} van ${roundData.totalRounds}`}
          </Text>

          <View style={styles.summaryRow}>
            <View
              style={[
                styles.summaryBox,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.summaryNum, { color: theme.olive }]}>
                {roundData.batchWords.length}
              </Text>
              <Text style={[styles.summaryLbl, { color: theme.textSecondary }]}>
                Woorden
              </Text>
            </View>

            <View
              style={[
                styles.summaryBox,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.summaryNum, { color: theme.primary }]}>
                {accuracy}%
              </Text>
              <Text style={[styles.summaryLbl, { color: theme.textSecondary }]}>
                Goed
              </Text>
            </View>

            <View
              style={[
                styles.summaryBox,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.summaryNum, { color: theme.saffron }]}>
                +{sessionXp}
              </Text>
              <Text style={[styles.summaryLbl, { color: theme.textSecondary }]}>
                XP
              </Text>
            </View>
          </View>

          <View style={styles.completeActions}>
            {isRemediationMode && examKey ? (
              <Pressable
                onPress={() => router.replace(`/exam/${examKey}` as any)}
                style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
              >
                <Text style={styles.primaryBtnText}>Terug naar toets</Text>
                <ArrowRight size={18} color="#FFFFFF" />
              </Pressable>
            ) : (
              <Pressable
                onPress={loadRound}
                style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
              >
                <Text style={styles.primaryBtnText}>
                  {isRefreshMode ? "Nog een keer opfrissen" : "Volgende ronde"}
                </Text>
                <ArrowRight size={18} color="#FFFFFF" />
              </Pressable>
            )}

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
        </View>
      </SafeAreaView>
    );
  }

  const progressPct = Math.round(((currentIdx + (isAnswered ? 1 : 0)) / steps.length) * 100);

  const getPromptLabel = () => {
    if (!currentStep) return "";
    if (currentStep.isRetry) return "Nog een keer proberen";
    switch (currentStep.type) {
      case "intro":
        return "Luister eerst · Nieuw woord";
      case "speak_shadow":
        return "Spreek na & vergelijk";
      case "surayt_to_nl":
        return "Kies de juiste vertaling";
      case "serto_only_to_nl":
        return "Lees het Serto en kies de vertaling";
      case "nl_to_surayt":
        return "Welk Surayt-woord is dit?";
      case "nl_to_surayt_type":
        return "Typ het Surayt-woord (fonetisch)";
      case "serto_tile_build":
        return "Bouw het woord in Serto";
      case "audio_only":
        return "Luister goed en kies de vertaling";
      case "dialogue_listen":
        return "Dialoog · Wat hoor je?";
    }
  };

  const reps = currentStep?.repetitions ?? 0;

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.background }]}
      edges={["top", "bottom"]}
    >
      <Animated.View style={[styles.container, keyboardLiftStyle]}>
        {/* 1. Schone Topbar: alleen Sluiten + Voortgangsbalk (geen overlap rechtsboven) */}
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} hitSlop={10} style={styles.closeBtn}>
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
        </View>

        {/* 2. Hoofdinhoud */}
        <ScrollView
          contentContainerStyle={[
            styles.stageContent,
            currentStep?.type === "nl_to_surayt_type" && styles.stageContentTop,
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={[styles.promptLabel, { color: theme.textSecondary }]}>
            {getPromptLabel()}
          </Text>

          {/* INTRO: Audio-eerst (1.5s vertraging op Latijn) + A/B Shadowing */}
          {currentStep?.type === "intro" && (
            <View
              style={[
                styles.introCard,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <DualScriptText
                serto={currentStep.word.suraytSerto}
                latin={showIntroLatin ? currentStep.word.suraytLat : " "}
                variant="hero"
                bold
                align="center"
              />

              <View style={[styles.divider, { backgroundColor: theme.border }]} />

              <Text style={[styles.introTranslation, { color: theme.textPrimary }]}>
                {currentStep.word.translationNl}
              </Text>

              {currentStep.word.pluralLat && (
                <Text style={[styles.pluralHint, { color: theme.textMuted }]}>
                  Meervoud: {currentStep.word.pluralLat}
                </Text>
              )}

              {/* Schone audiobalk: 0.75x · Luister */}
              <View style={styles.audioControlsRow}>
                <Pressable
                  onPress={() => handlePlayAudio(0.75)}
                  accessibilityLabel="Langzaam afspelen"
                  style={({ pressed }) => [
                    styles.audioCircleSecondary,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                      opacity: pressed ? 0.82 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.slowRateLabel, { color: theme.textSecondary }]}>
                    0.75x
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => handlePlayAudio(1.0)}
                  accessibilityLabel="Beluister uitspraak"
                  style={({ pressed }) => [
                    styles.audioCirclePrimary,
                    {
                      backgroundColor: theme.primary,
                      opacity: pressed ? 0.88 : 1,
                      transform: [{ scale: pressed ? 0.95 : 1 }],
                    },
                  ]}
                >
                  <Volume2 size={26} color="#FFFFFF" />
                </Pressable>
              </View>
            </View>
          )}

          {/* TOEGEWIJDE SPREEK-STAP (WhatsApp houd-ingedrukt + Native -> Jij) */}
          {currentStep?.type === "speak_shadow" && (
            <SpeakShadowStep
              word={currentStep.word}
              onComplete={handleSpeakingComplete}
              onSkipSpeakingSession={handleSkipSpeakingSession}
            />
          )}

          {/* RTL SERTO LETTERBOUWER */}
          {currentStep?.type === "serto_tile_build" && (
            <SertoTileBuilder
              word={currentStep.word}
              disabled={isAnswered}
              onSubmit={handleTileSubmit}
            />
          )}

          {/* FONETISCH TYPEN */}
          {currentStep?.type === "nl_to_surayt_type" && (
            <PhoneticTypeInput
              word={currentStep.word}
              disabled={isAnswered}
              onSubmit={handleTypingSubmit}
            />
          )}

          {/* 4-KEUZE STAPPEN (2-Kanaals Focus) */}
          {currentStep && currentStep.options.length > 0 && (
            <View style={styles.quizWrapper}>
              {currentStep.type === "surayt_to_nl" && (
                <View
                  style={[
                    styles.stimulusCard,
                    { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                  ]}
                >
                  <DualScriptText
                    serto={currentStep.word.suraytSerto}
                    latin={
                      reps <= 1 || latinHintRevealed
                        ? currentStep.word.suraytLat
                        : undefined
                    }
                    forceMode={
                      reps <= 1 || latinHintRevealed ? "dual" : "serto_only"
                    }
                    variant="2xl"
                    bold
                    align="center"
                  />

                  {reps === 2 && !latinHintRevealed && (
                    <Pressable
                      onPress={() => setLatinHintRevealed(true)}
                      style={[styles.inlineAudioPill, { backgroundColor: theme.surface }]}
                    >
                      <Eye size={14} color={theme.textSecondary} />
                      <Text style={[styles.audioSlowText, { color: theme.textSecondary }]}>
                        Uitspraak-hint
                      </Text>
                    </Pressable>
                  )}

                  <Pressable
                    onPress={() => handlePlayAudio(1.0)}
                    style={[styles.inlineAudioPill, { backgroundColor: theme.primarySoft }]}
                  >
                    <Volume2 size={16} color={theme.primary} />
                    <Text style={[styles.inlineAudioText, { color: theme.primary }]}>
                      Opnieuw horen
                    </Text>
                  </Pressable>
                </View>
              )}

              {currentStep.type === "serto_only_to_nl" && (
                <View
                  style={[
                    styles.stimulusCard,
                    { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                  ]}
                >
                  <DualScriptText
                    serto={
                      currentStep.useUnvocalizedSerto &&
                      currentStep.word.suraytSertoUnvocalized
                        ? currentStep.word.suraytSertoUnvocalized
                        : currentStep.word.suraytSerto
                    }
                    forceMode="serto_only"
                    variant="hero"
                    bold
                    align="center"
                  />
                </View>
              )}

              {(currentStep.type === "audio_only" ||
                currentStep.type === "dialogue_listen") && (
                <View
                  style={[
                    styles.stimulusCard,
                    { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                  ]}
                >
                  <Pressable
                    onPress={() => handlePlayAudio(1.0)}
                    style={({ pressed }) => [
                      styles.bigListenBtn,
                      {
                        backgroundColor: theme.primary,
                        transform: [{ scale: pressed ? 0.95 : 1 }],
                      },
                    ]}
                  >
                    <Volume2 size={34} color="#FFFFFF" />
                  </Pressable>

                  <Pressable
                    onPress={() => handlePlayAudio(0.75)}
                    style={[
                      styles.slowPillSmall,
                      { backgroundColor: theme.surface, borderColor: theme.border },
                    ]}
                  >
                    <Turtle size={15} color={theme.textSecondary} />
                    <Text style={[styles.audioSlowText, { color: theme.textSecondary }]}>
                      Langzaam (0.75x)
                    </Text>
                  </Pressable>
                </View>
              )}

              <View style={styles.optionsList}>
                {currentStep.options.map((opt) => {
                  const isSelected = selectedOptionId === opt.id;
                  let bg: string = theme.surfaceElevated;
                  let border: string = theme.border;
                  let textColor: string = theme.textPrimary;

                  if (isAnswered) {
                    if (opt.isCorrect) {
                      bg = theme.oliveSoft;
                      border = theme.olive;
                      textColor = theme.olive;
                    } else if (isSelected && !opt.isCorrect) {
                      bg = theme.primarySoft;
                      border = theme.error;
                      textColor = theme.error;
                    }
                  }

                  return (
                    <Pressable
                      key={opt.id}
                      disabled={isAnswered}
                      onPress={() => handleSelectOption(opt)}
                      style={({ pressed }) => [
                        styles.optionBtn,
                        {
                          backgroundColor: bg,
                          borderColor: border,
                          borderWidth: isAnswered && (opt.isCorrect || isSelected) ? 2 : 1.2,
                          opacity: !isAnswered && pressed ? 0.88 : 1,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          containsSyriacScript(opt.labelPrimary)
                            ? styles.optionTextSerto
                            : styles.optionText,
                          { color: textColor },
                        ]}
                      >
                        {containsSyriacScript(opt.labelPrimary)
                          ? padSertoText(cleanSertoDisplay(opt.labelPrimary))
                          : opt.labelPrimary}
                      </Text>

                      {isAnswered && opt.isCorrect && (
                        <CheckCircle2 size={20} color={theme.olive} />
                      )}
                      {isAnswered && isSelected && !opt.isCorrect && (
                        <XCircle size={20} color={theme.error} />
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </ScrollView>

        {/* 3. Onderste Actiebalk: alleen tonen wanneer er een knop of feedback is */}
        {(currentStep?.type === "intro" || isAnswered) && (
          <View
            style={[
              styles.bottomDock,
              { borderTopColor: theme.border, backgroundColor: theme.background },
            ]}
          >
            {currentStep?.type === "intro" && (
              <Pressable
                onPress={handleContinue}
                style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
              >
                <Text style={styles.primaryBtnText}>Begrepen</Text>
                <ArrowRight size={18} color="#FFFFFF" />
              </Pressable>
            )}

            {currentStep && currentStep.type !== "intro" && isAnswered && (
              <View>
                <View style={styles.feedbackRow}>
                  <View style={styles.feedbackTitleWrap}>
                    {isLastCorrect ? (
                      <CheckCircle2 size={18} color={theme.olive} />
                    ) : (
                      <RotateCcw size={18} color={theme.error} />
                    )}
                    <Text
                      style={[
                        styles.feedbackTitle,
                        { color: isLastCorrect ? theme.olive : theme.error },
                      ]}
                    >
                      {isLastCorrect ? (
                        feedbackNote ?? `Goed! +${lastEarnedXp} XP`
                      ) : currentStep.type === "dialogue_listen" &&
                        currentStep.sentence ? (
                        `Juiste zin: ${currentStep.sentence.suraytLat}`
                      ) : (
                        <>
                          {"Juiste antwoord: "}
                          <Text style={styles.feedbackSerto}>
                            {padSertoText(
                              cleanSertoDisplay(currentStep.word.suraytSerto)
                            )}
                          </Text>
                          {` · ${currentStep.word.suraytLat} (${currentStep.word.translationNl})`}
                        </>
                      )}
                    </Text>
                  </View>
                </View>

                <Pressable
                  onPress={handleContinue}
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: isLastCorrect ? theme.olive : theme.primary },
                  ]}
                >
                  <Text style={styles.primaryBtnText}>Volgende</Text>
                  <ArrowRight size={18} color="#FFFFFF" />
                </Pressable>
              </View>
            )}
          </View>
        )}
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  centerScreen: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  container: { flex: 1, width: "100%", maxWidth: 640, alignSelf: "center" },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 12,
  },
  closeBtn: { padding: 4 },
  progressTrack: { flex: 1, height: 8, borderRadius: 999, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 999 },
  roundMeta: { fontFamily: "NotoSans-Bold", fontSize: 12 },
  stageContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  stageContentTop: {
    justifyContent: "flex-start",
    paddingTop: 20,
  },
  promptLabel: {
    fontFamily: "NotoSans-Bold",
    fontSize: 13,
    textAlign: "center",
    marginBottom: 16,
  },
  introCard: {
    borderRadius: 24,
    borderWidth: 1,
    paddingVertical: 32,
    paddingHorizontal: 22,
    alignItems: "center",
  },
  divider: { width: "45%", height: 1, marginVertical: 20 },
  introTranslation: { fontFamily: "NotoSans-Bold", fontSize: 23, textAlign: "center" },
  pluralHint: { fontFamily: "NotoSans-Regular", fontSize: 13, marginTop: 6 },
  audioControlsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 18,
    marginTop: 28,
  },
  audioCirclePrimary: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },
  audioCircleSecondary: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  slowRateLabel: {
    fontFamily: "NotoSans-Bold",
    fontSize: 11,
  },
  audioSlowText: { fontFamily: "NotoSans-Bold", fontSize: 13 },
  quizWrapper: { flex: 1 },
  stimulusCard: {
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 22,
    paddingHorizontal: 18,
    alignItems: "center",
    marginBottom: 16,
  },
  inlineAudioPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    marginTop: 12,
  },
  inlineAudioText: { fontFamily: "NotoSans-Bold", fontSize: 13 },
  bigListenBtn: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },
  slowPillSmall: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    marginTop: 14,
  },
  optionsList: { gap: 10 },
  optionBtn: {
    minHeight: 54,
    borderRadius: 15,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  optionText: { fontFamily: "NotoSans-Bold", fontSize: 16, flex: 1, paddingRight: 8 },
  optionTextSerto: {
    fontFamily: "NotoSansSyriacWestern-Regular",
    fontSize: 24,
    lineHeight: 38,
    writingDirection: "rtl",
    includeFontPadding: true,
    paddingHorizontal: 6,
    flex: 1,
  },
  bottomDock: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    borderTopWidth: 1,
    minHeight: 74,
    justifyContent: "center",
  },
  feedbackRow: { marginBottom: 10 },
  feedbackTitleWrap: { flexDirection: "row", alignItems: "center", gap: 8 },
  feedbackTitle: { fontFamily: "NotoSans-Bold", fontSize: 14, flex: 1 },
  feedbackSerto: {
    fontFamily: "NotoSansSyriacWestern-Regular",
    fontSize: 22,
    writingDirection: "rtl",
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderRadius: 14,
  },
  primaryBtnText: { fontFamily: "NotoSans-Bold", color: "#FFFFFF", fontSize: 16 },
  secondaryBtn: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  secondaryBtnText: { fontFamily: "NotoSans-Bold", fontSize: 15 },
  completeWrapper: {
    flex: 1,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  completeBadge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  completeTitle: { fontFamily: "NotoSans-Bold", fontSize: 26, marginBottom: 6 },
  completeSub: {
    fontFamily: "NotoSans-Regular",
    fontSize: 14,
    marginBottom: 24,
    textAlign: "center",
  },
  summaryRow: { flexDirection: "row", gap: 12, width: "100%", marginBottom: 28 },
  summaryBox: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 16,
    alignItems: "center",
  },
  summaryNum: { fontFamily: "NotoSans-Bold", fontSize: 22 },
  summaryLbl: { fontFamily: "NotoSans-Regular", fontSize: 12, marginTop: 4 },
  completeActions: { width: "100%", gap: 10 },
  emptyTitle: { fontFamily: "NotoSans-Bold", fontSize: 16, textAlign: "center" },
});
