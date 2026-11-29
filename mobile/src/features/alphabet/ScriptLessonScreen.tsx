import React, { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  RotateCcw,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { alphabetRepository, studyContentRepository } from "../../core/db/repositories";
import { suraytAudio } from "../../engine/audio";
import { recordLessonCompletion } from "../../engine/tracker";
import { useAppStore } from "../../store/useAppStore";
import { useSuryoyeTheme } from "../../theme/colors";
import { padSertoText, SURAYT_FONTS } from "../../theme/typography";
import { AlphabetQuizQuestion } from "./engine/alphabetQuiz";
import {
  buildScriptLessonDeck,
  getNextScriptLesson,
  SCRIPT_PASS_THRESHOLD_PCT,
} from "./engine/scriptCurriculum";
import { ScriptIntroCardView } from "./components/ScriptIntroCardView";

type LessonPhase = "intro" | "quiz" | "summary";

interface QueuedQuestion {
  question: AlphabetQuizQuestion;
  isRetry: boolean;
}

/**
 * Interactive guided script lesson:
 * 1) Teach-first intro cards for the lesson's target letters/forms/vowels
 * 2) Targeted quiz with 1x retry on missed questions and >= 80% pass threshold
 * 3) Summary with XP reward and direct progression to the next script lesson or Lesson 1
 */
export default function ScriptLessonScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const silentMode = useAppStore((s) => s.reviewSilentMode);
  const setSilentMode = useAppStore((s) => s.setReviewSilentMode);

  const letters = useMemo(() => alphabetRepository.getAllLetters("syriac"), []);
  const vowels = useMemo(() => alphabetRepository.getAllVowels(), []);

  const [runSeed, setRunSeed] = useState(0);
  const deck = useMemo(() => {
    void runSeed;
    return id ? buildScriptLessonDeck(id, letters, vowels, { silentMode }) : null;
  }, [id, letters, vowels, silentMode, runSeed]);

  const [phase, setPhase] = useState<LessonPhase>("intro");
  const [introIndex, setIntroIndex] = useState(0);
  const [queue, setQueue] = useState<QueuedQuestion[]>(() =>
    deck ? deck.questions.map((q) => ({ question: q, isRetry: false })) : []
  );
  const [quizIndex, setQuizIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [firstPassCorrect, setFirstPassCorrect] = useState(0);
  const [summaryMeta, setSummaryMeta] = useState<{
    accuracyPct: number;
    passed: boolean;
    earnedXp: number;
  } | null>(null);

  const activeQuizItem = queue[quizIndex] ?? null;
  const activeQuestion = activeQuizItem?.question ?? null;
  const activeIntroCard = deck?.introCards[introIndex] ?? null;
  const nextScriptLesson = deck ? getNextScriptLesson(deck.lesson.id) : null;

  useEffect(() => {
    if (phase !== "quiz" || !activeQuestion || silentMode) return;
    if (
      activeQuestion.type === "audio_to_serto" &&
      (activeQuestion.audioUrl || activeQuestion.audioAltUrl)
    ) {
      suraytAudio.playPronunciation(
        activeQuestion.id,
        activeQuestion.audioUrl,
        1.0,
        activeQuestion.audioAltUrl
      );
    }
  }, [phase, activeQuestion, silentMode]);

  useEffect(() => {
    if (phase !== "intro" || !activeIntroCard || silentMode) return;
    if (activeIntroCard.audioUrl || activeIntroCard.audioAltUrl) {
      suraytAudio.playPronunciation(
        activeIntroCard.id,
        activeIntroCard.audioUrl,
        1.0,
        activeIntroCard.audioAltUrl
      );
    }
  }, [phase, activeIntroCard, silentMode]);

  if (!deck) {
    return (
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: theme.background }]}
        edges={["top"]}
      >
        <View style={styles.emptyWrap}>
          <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
            Schriftles niet gevonden.
          </Text>
          <Pressable
            onPress={() => router.back()}
            style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
          >
            <Text style={styles.primaryBtnText}>Terug</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const startQuizPhase = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setQueue(deck.questions.map((q) => ({ question: q, isRetry: false })));
    setQuizIndex(0);
    setSelectedId(null);
    setFirstPassCorrect(0);
    setPhase("quiz");
  };

  const handleNextIntro = () => {
    if (introIndex + 1 >= deck.introCards.length) {
      startQuizPhase();
      return;
    }
    Haptics.selectionAsync();
    setIntroIndex((prev) => prev + 1);
  };

  const handleSelectOption = (optionId: string) => {
    if (!activeQuizItem || !activeQuestion || selectedId !== null) return;
    setSelectedId(optionId);
    const isRight = optionId === activeQuestion.correctOptionId;
    if (isRight) {
      if (!activeQuizItem.isRetry) {
        setFirstPassCorrect((prev) => prev + 1);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      if (!activeQuizItem.isRetry) {
        setQueue((prev) => [...prev, { question: activeQuestion, isRetry: true }]);
      }
    }
  };

  const handleNextQuestion = () => {
    if (quizIndex + 1 >= queue.length) {
      const totalBase = Math.max(1, deck.questions.length);
      const accuracyPct = Math.round((firstPassCorrect / totalBase) * 100);
      const earnedXp = Math.max(
        10,
        firstPassCorrect * 3 + (accuracyPct >= SCRIPT_PASS_THRESHOLD_PCT ? 10 : 0)
      );
      const { passed } = studyContentRepository.recordScriptLessonCompletion(
        deck.lesson.id,
        accuracyPct,
        SCRIPT_PASS_THRESHOLD_PCT
      );
      setSummaryMeta({ accuracyPct, passed, earnedXp });
      setPhase("summary");
      recordLessonCompletion(earnedXp).catch((err) => {
        console.warn("Failed to record script lesson XP:", err);
      });
      return;
    }
    setQuizIndex((prev) => prev + 1);
    setSelectedId(null);
  };

  const handleRestart = () => {
    Haptics.selectionAsync();
    const nextSeed = runSeed + 1;
    setRunSeed(nextSeed);
    const refreshed = buildScriptLessonDeck(deck.lesson.id, letters, vowels, { silentMode });
    setIntroIndex(0);
    setQueue(refreshed ? refreshed.questions.map((q) => ({ question: q, isRetry: false })) : []);
    setQuizIndex(0);
    setSelectedId(null);
    setFirstPassCorrect(0);
    setSummaryMeta(null);
    setPhase("intro");
  };

  const toggleSilent = () => {
    Haptics.selectionAsync();
    setSilentMode(!silentMode);
  };

  if (phase === "summary" && summaryMeta) {
    const passedThisRun = summaryMeta.accuracyPct >= SCRIPT_PASS_THRESHOLD_PCT;
    return (
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: theme.background }]}
        edges={["top"]}
      >
        <View style={styles.summaryWrap}>
          <View
            style={[
              styles.awardCircle,
              { backgroundColor: passedThisRun ? theme.oliveSoft : theme.goldSoft },
            ]}
          >
            <Award size={36} color={passedThisRun ? theme.olive : theme.saffron} />
          </View>
          <Text style={[styles.summaryTitle, { color: theme.textPrimary }]}>
            {passedThisRun ? "Schriftles behaald" : "Bijna behaald"}
          </Text>
          <Text style={[styles.summarySub, { color: theme.textSecondary }]}>
            {passedThisRun
              ? `Je beheerst "${deck.lesson.titleNl}".`
              : `Behaal minimaal ${SCRIPT_PASS_THRESHOLD_PCT}% om deze schriftles af te ronden.`}
          </Text>

          <View style={styles.statsRow}>
            <View
              style={[
                styles.statCard,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.statVal, { color: theme.textPrimary }]}>
                {summaryMeta.accuracyPct}%
              </Text>
              <Text style={[styles.statLabel, { color: theme.textMuted }]}>Score</Text>
            </View>
            <View
              style={[
                styles.statCard,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.statVal, { color: theme.olive }]}>+{summaryMeta.earnedXp}</Text>
              <Text style={[styles.statLabel, { color: theme.textMuted }]}>XP</Text>
            </View>
          </View>

          {passedThisRun && nextScriptLesson ? (
            <Pressable
              onPress={() => router.replace(`/alphabet/lesson/${nextScriptLesson.id}` as any)}
              style={({ pressed }) => [
                styles.primaryBtn,
                { backgroundColor: theme.primary, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Text style={styles.primaryBtnText}>Volgende: {nextScriptLesson.titleNl}</Text>
              <ArrowRight size={16} color="#FFFFFF" />
            </Pressable>
          ) : passedThisRun ? (
            <Pressable
              onPress={() => router.replace("/(tabs)/learn" as any)}
              style={({ pressed }) => [
                styles.primaryBtn,
                { backgroundColor: theme.olive, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Text style={styles.primaryBtnText}>Naar het Leerpad (Eerste Woorden)</Text>
              <ArrowRight size={16} color="#FFFFFF" />
            </Pressable>
          ) : (
            <Pressable
              onPress={handleRestart}
              style={({ pressed }) => [
                styles.primaryBtn,
                { backgroundColor: theme.primary, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <RotateCcw size={16} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Opnieuw proberen</Text>
            </Pressable>
          )}

          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.secondaryBtn,
              { borderColor: theme.border, opacity: pressed ? 0.8 : 1 },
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

  const progressRatio =
    phase === "intro"
      ? ((introIndex + 1) / Math.max(1, deck.introCards.length)) * 0.4
      : 0.4 + ((quizIndex + 1) / Math.max(1, queue.length)) * 0.6;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={["top"]}>
      <View style={[styles.topBar, { borderBottomColor: theme.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Sluiten">
          <ArrowLeft size={22} color={theme.textPrimary} />
        </Pressable>
        <View style={styles.progressTrackWrap}>
          <Text style={[styles.topLessonTitle, { color: theme.textPrimary }]} numberOfLines={1}>
            {deck.lesson.titleNl}
          </Text>
          <View style={[styles.progressTrack, { backgroundColor: theme.border }]}>
            <View
              style={[
                styles.progressFill,
                { backgroundColor: theme.primary, width: `${Math.round(progressRatio * 100)}%` },
              ]}
            />
          </View>
        </View>
        <Pressable onPress={toggleSilent} hitSlop={8} accessibilityLabel="Geluid schakelen">
          {silentMode ? (
            <VolumeX size={20} color={theme.textMuted} />
          ) : (
            <Volume2 size={20} color={theme.primary} />
          )}
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {phase === "intro" && activeIntroCard ? (
          <>
            <View style={styles.phaseBanner}>
              <Text style={[styles.phaseKicker, { color: theme.primary }]}>
                STAP 1 · KENNISMAKING
              </Text>
              <Pressable onPress={startQuizPhase} hitSlop={8}>
                <Text style={[styles.skipIntroLink, { color: theme.textSecondary }]}>
                  Sla uitleg over
                </Text>
              </Pressable>
            </View>

            <ScriptIntroCardView
              card={activeIntroCard}
              stepIndex={introIndex}
              totalSteps={deck.introCards.length}
            />

            <Pressable
              onPress={handleNextIntro}
              style={({ pressed }) => [
                styles.primaryBtn,
                styles.fullWidthBtn,
                { backgroundColor: theme.primary, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Text style={styles.primaryBtnText}>
                {introIndex + 1 >= deck.introCards.length ? "Start oefenronde" : "Volgende teken"}
              </Text>
              <ArrowRight size={16} color="#FFFFFF" />
            </Pressable>
          </>
        ) : activeQuestion ? (
          <>
            <View style={styles.phaseBanner}>
              <Text style={[styles.phaseKicker, { color: theme.primary }]}>
                {activeQuizItem?.isRetry ? "HERKANSING" : "STAP 2 · OEFENEN"}
              </Text>
              <Text style={[styles.counterLabel, { color: theme.textMuted }]}>
                Vraag {quizIndex + 1} / {queue.length}
              </Text>
            </View>

            <View
              style={[
                styles.promptCard,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.promptTitle, { color: theme.textPrimary }]}>
                {activeQuestion.promptTitleNl}
              </Text>
              {activeQuestion.promptSubtitleNl && (
                <Text style={[styles.promptSub, { color: theme.textSecondary }]}>
                  {activeQuestion.promptSubtitleNl}
                </Text>
              )}

              {activeQuestion.promptSerto && (
                <Text style={[styles.promptSerto, { color: theme.primary }]}>
                  {padSertoText(activeQuestion.promptSerto)}
                </Text>
              )}

              {activeQuestion.type === "audio_to_serto" &&
                (activeQuestion.audioUrl || activeQuestion.audioAltUrl) && (
                  <Pressable
                    onPress={() =>
                      suraytAudio.playPronunciation(
                        activeQuestion.id,
                        activeQuestion.audioUrl,
                        1.0,
                        activeQuestion.audioAltUrl
                      )
                    }
                    style={({ pressed }) => [
                      styles.audioTrigger,
                      { backgroundColor: theme.primarySoft, opacity: pressed ? 0.8 : 1 },
                    ]}
                  >
                    <Volume2 size={26} color={theme.primary} />
                    <Text style={[styles.audioTriggerText, { color: theme.primary }]}>
                      Speel af
                    </Text>
                  </Pressable>
                )}
            </View>

            <View style={styles.optionsGrid}>
              {activeQuestion.options.map((opt) => {
                const isSelected = selectedId === opt.id;
                const isCorrect = opt.id === activeQuestion.correctOptionId;
                const showResult = selectedId !== null;

                let borderColor = theme.border;
                let bg = theme.surfaceElevated;
                if (showResult && isCorrect) {
                  borderColor = theme.olive;
                  bg = theme.oliveSoft;
                } else if (showResult && isSelected && !isCorrect) {
                  borderColor = theme.error;
                  bg = theme.primarySoft;
                }

                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => handleSelectOption(opt.id)}
                    disabled={showResult}
                    style={({ pressed }) => [
                      styles.optionCard,
                      {
                        backgroundColor: bg,
                        borderColor,
                        opacity: pressed && !showResult ? 0.82 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        opt.isSerto ? styles.optionSerto : styles.optionLatin,
                        { color: theme.textPrimary },
                      ]}
                    >
                      {opt.isSerto ? padSertoText(opt.label) : opt.label}
                    </Text>
                    {opt.sublabel && (
                      <Text style={[styles.optionSub, { color: theme.textSecondary }]}>
                        {opt.sublabel}
                      </Text>
                    )}
                  </Pressable>
                );
              })}
            </View>

            {selectedId !== null && (
              <View
                style={[
                  styles.feedbackBox,
                  {
                    backgroundColor:
                      selectedId === activeQuestion.correctOptionId
                        ? theme.oliveSoft
                        : theme.primarySoft,
                    borderColor:
                      selectedId === activeQuestion.correctOptionId ? theme.olive : theme.error,
                  },
                ]}
              >
                <View style={styles.feedbackHeader}>
                  {selectedId === activeQuestion.correctOptionId ? (
                    <CheckCircle2 size={18} color={theme.olive} />
                  ) : (
                    <XCircle size={18} color={theme.error} />
                  )}
                  <Text
                    style={[
                      styles.feedbackTitle,
                      {
                        color:
                          selectedId === activeQuestion.correctOptionId ? theme.olive : theme.error,
                      },
                    ]}
                  >
                    {selectedId === activeQuestion.correctOptionId ? "Goed!" : "Niet helemaal"}
                  </Text>
                </View>
                <Text style={[styles.feedbackText, { color: theme.textPrimary }]}>
                  {activeQuestion.explanationNl}
                </Text>
                <Pressable
                  onPress={handleNextQuestion}
                  style={({ pressed }) => [
                    styles.nextBtn,
                    { backgroundColor: theme.primary, opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <Text style={styles.nextBtnText}>
                    {quizIndex + 1 >= queue.length ? "Bekijk resultaat" : "Volgende"}
                  </Text>
                </Pressable>
              </View>
            )}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 12,
  },
  progressTrackWrap: { flex: 1, gap: 5 },
  topLessonTitle: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 13 },
  progressTrack: { height: 6, borderRadius: 3, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 3 },
  scrollContent: { padding: 16, paddingBottom: 38, gap: 14 },
  phaseBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  phaseKicker: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
    letterSpacing: 1,
  },
  skipIntroLink: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
    textDecorationLine: "underline",
  },
  counterLabel: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 12 },
  promptCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  promptTitle: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 17, textAlign: "center" },
  promptSub: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 13, textAlign: "center" },
  promptSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 56,
    lineHeight: 84,
    paddingHorizontal: 14,
    includeFontPadding: true,
    writingDirection: "rtl",
    marginTop: 4,
  },
  audioTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 999,
    marginTop: 8,
  },
  audioTriggerText: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 14 },
  optionsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  optionCard: {
    width: "48.2%",
    borderRadius: 16,
    borderWidth: 1.5,
    paddingVertical: 16,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 84,
  },
  optionSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 38,
    lineHeight: 56,
    paddingHorizontal: 8,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  optionLatin: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 16, textAlign: "center" },
  optionSub: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    marginTop: 2,
    textAlign: "center",
  },
  feedbackBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  feedbackHeader: { flexDirection: "row", alignItems: "center", gap: 6 },
  feedbackTitle: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 15 },
  feedbackText: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 13, lineHeight: 19 },
  nextBtn: {
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 4,
  },
  nextBtnText: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 14, color: "#FFFFFF" },
  summaryWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    gap: 12,
  },
  awardCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryTitle: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 22 },
  summarySub: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 14, textAlign: "center" },
  statsRow: { flexDirection: "row", gap: 12, marginVertical: 8 },
  statCard: {
    minWidth: 110,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 18,
    alignItems: "center",
  },
  statVal: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 22 },
  statLabel: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 12, marginTop: 2 },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 20,
    width: "100%",
    maxWidth: 320,
  },
  fullWidthBtn: {
    maxWidth: "100%",
  },
  primaryBtnText: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 15, color: "#FFFFFF" },
  secondaryBtn: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 20,
    width: "100%",
    maxWidth: 320,
    alignItems: "center",
  },
  secondaryBtnText: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 14 },
  emptyWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 14,
    padding: 24,
  },
  emptyText: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 15 },
});
