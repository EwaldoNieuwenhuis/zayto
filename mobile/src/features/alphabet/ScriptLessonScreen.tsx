import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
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
import {
  alphabetRepository,
  analyticsRepository,
  examRepository,
  studyContentRepository,
} from "../../core/db/repositories";
import { SkillPillar, SrsItemType } from "../../db/schema";
import { suraytAudio } from "../../engine/audio";
import { recordExerciseAttempt, recordLessonCompletion } from "../../engine/tracker";
import { useAppStore } from "../../store/useAppStore";
import { useSuryoyeTheme } from "../../theme/colors";
import { padSertoText, SURAYT_FONTS } from "../../theme/typography";
import {
  buildScriptLessonDeck,
  buildScriptRemediationDeck,
  getNextScriptLesson,
  SCRIPT_LESSONS,
  SCRIPT_PASS_THRESHOLD_PCT,
  ScriptLessonStep,
} from "./engine/scriptCurriculum";
import { SCRIPT_PHASE_EXAM_KEY } from "./engine/scriptExamEngine";
import { ScriptIntroCardView } from "./components/ScriptIntroCardView";

type QueuedStep = ScriptLessonStep & { isRetry?: boolean };

function nowMs(): number {
  return Date.now();
}

/**
 * Calm, single-viewport guided script lesson screen running interleaved micro-loops
 * (2-3 intro cards followed immediately by targeted retrieval questions) with a fixed
 * bottom action dock protected by both top and bottom safe-area insets.
 */
export default function ScriptLessonScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const { id, mode, examKey } = useLocalSearchParams<{
    id: string;
    mode?: string;
    examKey?: string;
  }>();
  const isRemediationMode = mode === "remediation";
  const isWeakMode = mode === "weak";
  const isTargetedMode = isRemediationMode || isWeakMode;

  const silentMode = useAppStore((s) => s.reviewSilentMode);
  const setSilentMode = useAppStore((s) => s.setReviewSilentMode);

  const letters = useMemo(() => alphabetRepository.getAllLetters("syriac"), []);
  const vowels = useMemo(() => alphabetRepository.getAllVowels(), []);

  const [runSeed, setRunSeed] = useState(0);
  const deck = useMemo(() => {
    void runSeed;
    if (isTargetedMode) {
      const targetExamKey = examKey || SCRIPT_PHASE_EXAM_KEY;
      const targetIds = isRemediationMode
        ? (examRepository.getResult(targetExamKey)?.remediationWordIds ?? [])
        : analyticsRepository.getScriptMasteryBreakdown().weakItems.map((i) => i.id);
      const questions = buildScriptRemediationDeck(targetIds, letters, vowels, {
        silentMode,
        count: 5,
      });
      return {
        lesson: {
          ...SCRIPT_LESSONS[0],
          titleNl: isRemediationMode ? "Fouten oefenen: Het Schrift" : "Zwakke tekens oefenen",
        },
        steps: questions.map((question): ScriptLessonStep => ({ kind: "quiz", question })),
        introCards: [],
        questions,
        totalQuizQuestions: questions.length,
      };
    }
    return id ? buildScriptLessonDeck(id, letters, vowels, { silentMode }) : null;
  }, [id, isTargetedMode, isRemediationMode, examKey, letters, vowels, silentMode, runSeed]);

  const [queue, setQueue] = useState<QueuedStep[]>(() => (deck ? [...deck.steps] : []));
  const [stepIndex, setStepIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [firstPassCorrect, setFirstPassCorrect] = useState(0);
  const [summaryMeta, setSummaryMeta] = useState<{
    accuracyPct: number;
    passed: boolean;
    earnedXp: number;
  } | null>(null);
  const stepStartRef = useRef<number>(0);

  const activeStep = queue[stepIndex] ?? null;
  const nextStep = queue[stepIndex + 1] ?? null;
  const nextScriptLesson = !isTargetedMode && deck ? getNextScriptLesson(deck.lesson.id) : null;

  useEffect(() => {
    stepStartRef.current = nowMs();
  }, [stepIndex]);

  useEffect(() => {
    if (!activeStep || summaryMeta || silentMode) return;
    if (activeStep.kind === "intro") {
      if (activeStep.card.audioUrl || activeStep.card.audioAltUrl) {
        suraytAudio.playPronunciation(
          activeStep.card.id,
          activeStep.card.audioUrl,
          1.0,
          activeStep.card.audioAltUrl
        );
      }
      return;
    }
    if (
      activeStep.question.type === "audio_to_serto" &&
      (activeStep.question.audioUrl || activeStep.question.audioAltUrl)
    ) {
      suraytAudio.playPronunciation(
        activeStep.question.id,
        activeStep.question.audioUrl,
        1.0,
        activeStep.question.audioAltUrl
      );
    }
  }, [activeStep, summaryMeta, silentMode]);

  if (!deck) {
    return (
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: theme.background }]}
        edges={["top", "bottom"]}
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

  const finishLesson = (finalCorrect: number) => {
    const totalBase = Math.max(1, deck.totalQuizQuestions);
    const accuracyPct = Math.round((finalCorrect / totalBase) * 100);
    const earnedXp = Math.max(
      10,
      finalCorrect * 3 + (accuracyPct >= SCRIPT_PASS_THRESHOLD_PCT ? 10 : 0)
    );
    let passed = true;
    if (isRemediationMode) {
      examRepository.clearRemediation(examKey || SCRIPT_PHASE_EXAM_KEY);
    } else if (!isWeakMode) {
      const res = studyContentRepository.recordScriptLessonCompletion(
        deck.lesson.id,
        accuracyPct,
        SCRIPT_PASS_THRESHOLD_PCT
      );
      passed = res.passed;
    }
    setSummaryMeta({ accuracyPct, passed, earnedXp });
    recordLessonCompletion(earnedXp).catch((err) => {
      console.warn("Failed to record script lesson XP:", err);
    });
  };

  const handleAdvance = () => {
    if (stepIndex + 1 >= queue.length) {
      finishLesson(firstPassCorrect);
      return;
    }
    Haptics.selectionAsync();
    setStepIndex((prev) => prev + 1);
    setSelectedId(null);
  };

  const handleSelectOption = (optionId: string) => {
    if (!activeStep || activeStep.kind !== "quiz" || selectedId !== null) return;
    setSelectedId(optionId);
    const q = activeStep.question;
    const isRight = optionId === q.correctOptionId;
    const responseTimeMs =
      stepStartRef.current > 0 ? Math.max(400, nowMs() - stepStartRef.current) : 400;

    if (!activeStep.isRetry && q.correctOptionId && !q.correctOptionId.startsWith("syl_")) {
      const itemType: SrsItemType = q.type === "vowel_to_sound" ? "vowel" : "letter";
      const skillPillar: SkillPillar =
        q.type === "audio_to_serto"
          ? "listening"
          : q.type === "joining_to_letter"
            ? "grammar_roots"
            : "serto_reading";
      recordExerciseAttempt({
        itemId: q.correctOptionId,
        itemType,
        skillPillar,
        isCorrect: isRight,
        responseTimeMs,
        isRetry: false,
      }).catch(() => {});
    }

    if (isRight) {
      if (!activeStep.isRetry) {
        setFirstPassCorrect((prev) => prev + 1);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      if (!activeStep.isRetry) {
        setQueue((prev) => [
          ...prev,
          { kind: "quiz", question: activeStep.question, isRetry: true },
        ]);
      }
    }
  };

  const handleRestart = () => {
    Haptics.selectionAsync();
    const nextSeed = runSeed + 1;
    setRunSeed(nextSeed);
    const refreshed = buildScriptLessonDeck(deck.lesson.id, letters, vowels, { silentMode });
    setQueue(refreshed ? [...refreshed.steps] : []);
    setStepIndex(0);
    setSelectedId(null);
    setFirstPassCorrect(0);
    setSummaryMeta(null);
  };

  const toggleSilent = () => {
    Haptics.selectionAsync();
    setSilentMode(!silentMode);
  };

  if (summaryMeta) {
    const passedThisRun = summaryMeta.accuracyPct >= SCRIPT_PASS_THRESHOLD_PCT;
    return (
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: theme.background }]}
        edges={["top", "bottom"]}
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
            {isRemediationMode
              ? "Fouten geoefend"
              : isWeakMode
                ? "Zwakke tekens geoefend"
                : passedThisRun
                  ? "Schriftles behaald"
                  : "Bijna behaald"}
          </Text>
          <Text style={[styles.summarySub, { color: theme.textSecondary }]}>
            {isRemediationMode
              ? "Fasetoets 1: Het Schrift staat weer open voor een nieuwe poging."
              : isWeakMode
                ? "Je schrift-SRS is bijgewerkt op basis van deze oefenronde."
                : passedThisRun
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

          {isRemediationMode ? (
            <Pressable
              onPress={() => router.replace("/alphabet/exam?mode=phase" as any)}
              style={({ pressed }) => [
                styles.primaryBtn,
                { backgroundColor: theme.saffron, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Text style={[styles.primaryBtnText, { color: "#231F1C" }]}>
                Start Fasetoets 1: Het Schrift
              </Text>
              <ArrowRight size={16} color="#231F1C" />
            </Pressable>
          ) : isWeakMode ? (
            <Pressable
              onPress={() => router.back()}
              style={({ pressed }) => [
                styles.primaryBtn,
                { backgroundColor: theme.olive, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Text style={styles.primaryBtnText}>Terug naar Voortgang</Text>
              <ArrowRight size={16} color="#FFFFFF" />
            </Pressable>
          ) : passedThisRun && nextScriptLesson ? (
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
              onPress={() => router.replace("/alphabet/exam?mode=phase" as any)}
              style={({ pressed }) => [
                styles.primaryBtn,
                { backgroundColor: theme.saffron, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Text style={[styles.primaryBtnText, { color: "#231F1C" }]}>
                Start Fasetoets 1: Het Schrift
              </Text>
              <ArrowRight size={16} color="#231F1C" />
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

  const progressPct = Math.round(((stepIndex + 1) / Math.max(1, queue.length)) * 100);
  const introCtaLabel = nextStep?.kind === "quiz" ? "Oefen nu" : "Doorgaan";

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.background }]}
      edges={["top", "bottom"]}
    >
      {/* 1. Compact Top Bar: Back + Single Honest Progress Bar + Neutral Mute Pill */}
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
                { backgroundColor: theme.primary, width: `${progressPct}%` },
              ]}
            />
          </View>
        </View>
        <Pressable
          onPress={toggleSilent}
          hitSlop={8}
          accessibilityLabel={silentMode ? "Geluid aanzetten" : "Stil oefenen aanzetten"}
          style={[styles.mutePill, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          {silentMode ? (
            <VolumeX size={14} color={theme.textMuted} />
          ) : (
            <Volume2 size={14} color={theme.textSecondary} />
          )}
          <Text style={[styles.mutePillText, { color: theme.textSecondary }]}>
            {silentMode ? "Stil" : "Geluid"}
          </Text>
        </Pressable>
      </View>

      {/* 2. Fixed Single-Viewport Middle Stage (Zero Forced Scrolling) */}
      <View style={styles.stage}>
        {activeStep?.kind === "intro" ? (
          <ScriptIntroCardView card={activeStep.card} />
        ) : activeStep?.kind === "quiz" ? (
          <View style={styles.quizStage}>
            {activeStep.isRetry && (
              <View style={[styles.retryBadge, { backgroundColor: theme.goldSoft }]}>
                <Text style={[styles.retryBadgeText, { color: theme.textPrimary }]}>
                  HERKANSING
                </Text>
              </View>
            )}

            <View style={styles.promptWrap}>
              <Text style={[styles.promptTitle, { color: theme.textPrimary }]}>
                {activeStep.question.promptTitleNl}
              </Text>

              {activeStep.question.promptSerto && (
                <Text style={[styles.promptSerto, { color: theme.primary }]}>
                  {padSertoText(activeStep.question.promptSerto)}
                </Text>
              )}

              {activeStep.question.type === "audio_to_serto" &&
                (activeStep.question.audioUrl || activeStep.question.audioAltUrl) && (
                  <Pressable
                    onPress={() =>
                      suraytAudio.playPronunciation(
                        activeStep.question.id,
                        activeStep.question.audioUrl,
                        1.0,
                        activeStep.question.audioAltUrl
                      )
                    }
                    style={({ pressed }) => [
                      styles.audioTrigger,
                      { backgroundColor: theme.primarySoft, opacity: pressed ? 0.8 : 1 },
                    ]}
                  >
                    <Volume2 size={24} color={theme.primary} />
                    <Text style={[styles.audioTriggerText, { color: theme.primary }]}>
                      Speel af
                    </Text>
                  </Pressable>
                )}
            </View>

            <View style={styles.optionsGrid}>
              {activeStep.question.options.map((opt) => {
                const isSelected = selectedId === opt.id;
                const isCorrect = opt.id === activeStep.question.correctOptionId;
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
          </View>
        ) : null}
      </View>

      {/* 3. Fixed Bottom Action Dock (Protected Above Android System Navigation Bar) */}
      <View style={styles.bottomDock}>
        {activeStep?.kind === "intro" ? (
          <Pressable
            onPress={handleAdvance}
            style={({ pressed }) => [
              styles.dockPrimaryBtn,
              { backgroundColor: theme.primary, opacity: pressed ? 0.86 : 1 },
            ]}
          >
            <Text style={styles.primaryBtnText}>{introCtaLabel}</Text>
            <ArrowRight size={17} color="#FFFFFF" />
          </Pressable>
        ) : activeStep?.kind === "quiz" && selectedId !== null ? (
          <View style={styles.feedbackDock}>
            <View
              style={[
                styles.feedbackBanner,
                {
                  backgroundColor:
                    selectedId === activeStep.question.correctOptionId
                      ? theme.oliveSoft
                      : theme.primarySoft,
                  borderColor:
                    selectedId === activeStep.question.correctOptionId ? theme.olive : theme.error,
                },
              ]}
            >
              {selectedId === activeStep.question.correctOptionId ? (
                <CheckCircle2 size={18} color={theme.olive} />
              ) : (
                <XCircle size={18} color={theme.error} />
              )}
              <Text style={[styles.feedbackLine, { color: theme.textPrimary }]} numberOfLines={2}>
                {activeStep.question.explanationNl}
              </Text>
            </View>
            <Pressable
              onPress={handleAdvance}
              style={({ pressed }) => [
                styles.dockPrimaryBtn,
                {
                  backgroundColor:
                    selectedId === activeStep.question.correctOptionId
                      ? theme.olive
                      : theme.primary,
                  opacity: pressed ? 0.86 : 1,
                },
              ]}
            >
              <Text style={styles.primaryBtnText}>
                {stepIndex + 1 >= queue.length ? "Bekijk resultaat" : "Volgende"}
              </Text>
              <ArrowRight size={17} color="#FFFFFF" />
            </Pressable>
          </View>
        ) : (
          <View style={styles.dockHintWrap}>
            <Text style={[styles.dockHintText, { color: theme.textMuted }]}>
              Kies het juiste antwoord
            </Text>
          </View>
        )}
      </View>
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
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  progressTrackWrap: { flex: 1, gap: 5 },
  topLessonTitle: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 13 },
  progressTrack: { height: 6, borderRadius: 3, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 3 },
  mutePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  mutePillText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
  },
  stage: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 18,
  },
  quizStage: {
    width: "100%",
    alignItems: "center",
    gap: 18,
  },
  retryBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  retryBadgeText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 10,
    letterSpacing: 0.8,
  },
  promptWrap: {
    alignItems: "center",
    gap: 8,
  },
  promptTitle: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 18,
    textAlign: "center",
  },
  promptSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 60,
    lineHeight: 88,
    paddingHorizontal: 14,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  audioTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 999,
    marginTop: 6,
  },
  audioTriggerText: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 14 },
  optionsGrid: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
  },
  optionCard: {
    width: "48.5%",
    borderRadius: 16,
    borderWidth: 1.5,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 82,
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
  bottomDock: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 14,
  },
  dockPrimaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 20,
    width: "100%",
  },
  feedbackDock: {
    gap: 10,
  },
  feedbackBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  feedbackLine: {
    flex: 1,
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 13,
    lineHeight: 18,
  },
  dockHintWrap: {
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  dockHintText: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 13,
  },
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
