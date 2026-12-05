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
import { AlphabetQuizQuestion, buildAlphabetQuiz } from "./engine/alphabetQuiz";
import { SCRIPT_PLACEMENT_PASS_PCT } from "./engine/scriptCurriculum";

const ROUND_SIZE = 10;

/**
 * Interactive 10-question practice round for Surayt letters, joining forms, and Zow'e vowels.
 * Supports `?mode=placement` for learners who already read Serto and want to test out of Part 1.
 */
export default function AlphabetPracticeScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const { mode, focus } = useLocalSearchParams<{ mode?: string; focus?: string }>();
  const isPlacementMode = mode === "placement";
  const quizFocus = isPlacementMode
    ? "all"
    : focus === "letters" || focus === "vowels"
      ? focus
      : "all";
  const silentMode = useAppStore((s) => s.reviewSilentMode);
  const setSilentMode = useAppStore((s) => s.setReviewSilentMode);

  const letters = useMemo(() => alphabetRepository.getAllLetters("syriac"), []);
  const vowels = useMemo(() => alphabetRepository.getAllVowels(), []);

  const [roundSeed, setRoundSeed] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [isFinished, setIsFinished] = useState(false);

  const questions = useMemo<AlphabetQuizQuestion[]>(() => {
    void roundSeed;
    return buildAlphabetQuiz(letters, vowels, {
      count: ROUND_SIZE,
      silentMode,
      focus: quizFocus,
    });
  }, [letters, vowels, silentMode, quizFocus, roundSeed]);

  const current = questions[currentIndex] ?? null;

  useEffect(() => {
    if (!current || isFinished || silentMode) return;
    if (current.type === "audio_to_serto" && (current.audioUrl || current.audioAltUrl)) {
      suraytAudio.playPronunciation(current.id, current.audioUrl, 1.0, current.audioAltUrl);
    }
  }, [current, isFinished, silentMode]);

  const handleSelect = (optionId: string) => {
    if (!current || selectedId !== null) return;
    setSelectedId(optionId);
    const isRight = optionId === current.correctOptionId;
    if (isRight) {
      setCorrectCount((prev) => prev + 1);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  const handleNext = () => {
    if (currentIndex + 1 >= questions.length) {
      const accuracyPct = Math.round((correctCount / questions.length) * 100);
      const earnedXp = Math.max(5, correctCount * 2);
      setIsFinished(true);
      try {
        studyContentRepository.recordAlphabetQuizScore(accuracyPct);
        if (isPlacementMode && accuracyPct >= SCRIPT_PLACEMENT_PASS_PCT) {
          studyContentRepository.setScriptPhaseSkipped(true);
        }
      } catch (err) {
        console.warn("Failed to record alphabet quiz milestone:", err);
      }
      recordLessonCompletion(earnedXp).catch((err) => {
        console.warn("Failed to record alphabet practice XP:", err);
      });
      return;
    }
    setCurrentIndex((prev) => prev + 1);
    setSelectedId(null);
  };

  const handleRestart = () => {
    Haptics.selectionAsync();
    setRoundSeed((prev) => prev + 1);
    setCurrentIndex(0);
    setSelectedId(null);
    setCorrectCount(0);
    setIsFinished(false);
  };

  const toggleSilent = () => {
    Haptics.selectionAsync();
    setSilentMode(!silentMode);
  };

  if (questions.length === 0) {
    return (
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: theme.background }]}
        edges={["top"]}
      >
        <View style={styles.emptyWrap}>
          <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
            Geen alfabetgegevens beschikbaar om te oefenen.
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

  if (isFinished) {
    const accuracyPct = Math.round((correctCount / questions.length) * 100);
    const earnedXp = Math.max(5, correctCount * 2);
    const placementPassed = isPlacementMode && accuracyPct >= SCRIPT_PLACEMENT_PASS_PCT;

    return (
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: theme.background }]}
        edges={["top"]}
      >
        <View style={styles.summaryWrap}>
          <View
            style={[
              styles.awardCircle,
              {
                backgroundColor:
                  isPlacementMode && !placementPassed ? theme.primarySoft : theme.oliveSoft,
              },
            ]}
          >
            {isPlacementMode && !placementPassed ? (
              <XCircle size={36} color={theme.primary} />
            ) : (
              <Award size={36} color={theme.olive} />
            )}
          </View>
          <Text style={[styles.summaryTitle, { color: theme.textPrimary }]}>
            {isPlacementMode
              ? placementPassed
                ? "Geslaagd voor de leestest"
                : "Nog niet helemaal vrijgesteld"
              : "Alfabetronde voltooid"}
          </Text>
          <Text style={[styles.summarySub, { color: theme.textSecondary }]}>
            {isPlacementMode
              ? placementPassed
                ? "Je kunt het Serto-schrift lezen. Deel 1 is afgerond en Deel 2 staat voor je klaar."
                : `Je scoorde ${accuracyPct}% (${SCRIPT_PLACEMENT_PASS_PCT}% nodig). Deel 1 leert je het schrift stap voor stap in 5 korte lessen.`
              : "Goed geoefend met letters, verbindingsvormen en klinkers."}
          </Text>

          <View style={styles.statsRow}>
            <View
              style={[
                styles.statCard,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.statVal, { color: theme.textPrimary }]}>
                {correctCount}/{questions.length}
              </Text>
              <Text style={[styles.statLabel, { color: theme.textMuted }]}>Goed</Text>
            </View>
            <View
              style={[
                styles.statCard,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <Text
                style={[
                  styles.statVal,
                  { color: isPlacementMode && !placementPassed ? theme.primary : theme.olive },
                ]}
              >
                {accuracyPct}%
              </Text>
              <Text style={[styles.statLabel, { color: theme.textMuted }]}>Score</Text>
            </View>
            <View
              style={[
                styles.statCard,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.statVal, { color: theme.primary }]}>+{earnedXp} XP</Text>
              <Text style={[styles.statLabel, { color: theme.textMuted }]}>Beloning</Text>
            </View>
          </View>

          {isPlacementMode ? (
            placementPassed ? (
              <Pressable
                onPress={() => router.replace("/(tabs)" as any)}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: theme.primary, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Text style={styles.primaryBtnText}>Naar Eerste Woorden</Text>
                <ArrowRight size={16} color="#FFFFFF" />
              </Pressable>
            ) : (
              <>
                <Pressable
                  onPress={() => router.replace("/alphabet/lesson/script_01_letters_a" as any)}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    { backgroundColor: theme.primary, opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <Text style={styles.primaryBtnText}>Start Deel 1: Het Schrift</Text>
                  <ArrowRight size={16} color="#FFFFFF" />
                </Pressable>
                <Pressable
                  onPress={handleRestart}
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    {
                      backgroundColor: theme.surfaceElevated,
                      borderColor: theme.border,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.secondaryBtnText, { color: theme.textPrimary }]}>
                    Leestest opnieuw proberen
                  </Text>
                </Pressable>
              </>
            )
          ) : (
            <>
              <Pressable
                onPress={handleRestart}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: theme.primary, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <RotateCcw size={16} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Nog een ronde</Text>
              </Pressable>

              <Pressable
                onPress={() => router.back()}
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  {
                    backgroundColor: theme.surfaceElevated,
                    borderColor: theme.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text style={[styles.secondaryBtnText, { color: theme.textPrimary }]}>
                  Terug naar alfabet
                </Text>
              </Pressable>
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  const progressPct = ((currentIndex + (selectedId ? 1 : 0)) / questions.length) * 100;
  const isAnswered = selectedId !== null;
  const isCorrect = selectedId === current?.correctOptionId;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={["top"]}>
      <View style={styles.headerRow}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Terug">
          <ArrowLeft size={22} color={theme.textPrimary} />
        </Pressable>
        <View style={[styles.progressTrack, { backgroundColor: theme.border }]}>
          <View
            style={[
              styles.progressFill,
              { backgroundColor: theme.primary, width: `${progressPct}%` },
            ]}
          />
        </View>
        <Text style={[styles.stepCounter, { color: theme.textMuted }]}>
          {currentIndex + 1}/{questions.length}
        </Text>
        <Pressable
          onPress={toggleSilent}
          hitSlop={10}
          accessibilityLabel={silentMode ? "Geluid aanzetten" : "Stil oefenen"}
        >
          {silentMode ? (
            <VolumeX size={20} color={theme.textMuted} />
          ) : (
            <Volume2 size={20} color={theme.primary} />
          )}
        </Pressable>
      </View>

      {current && (
        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          {isPlacementMode && (
            <View
              style={[
                styles.placementBanner,
                { backgroundColor: theme.primarySoft, borderColor: theme.primary },
              ]}
            >
              <Text style={[styles.placementKicker, { color: theme.primary }]}>
                SNELLE LEESTEST (DEEL 1)
              </Text>
              <Text style={[styles.placementSub, { color: theme.textSecondary }]}>
                Haal minstens {SCRIPT_PLACEMENT_PASS_PCT}% om direct door te gaan naar woorden.
              </Text>
            </View>
          )}
          <Text style={[styles.promptTitle, { color: theme.textPrimary }]}>
            {current.promptTitleNl}
          </Text>
          {Boolean(current.promptSubtitleNl) && (
            <Text style={[styles.promptSub, { color: theme.textSecondary }]}>
              {current.promptSubtitleNl}
            </Text>
          )}

          <View
            style={[
              styles.promptCard,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
          >
            {Boolean(current.promptSerto) && (
              <Text style={[styles.promptSerto, { color: theme.textPrimary }]}>
                {padSertoText(current.promptSerto)}
              </Text>
            )}

            {Boolean(current.audioUrl || current.audioAltUrl) && (
              <View style={styles.audioControls}>
                <Pressable
                  onPress={() =>
                    suraytAudio.playPronunciation(
                      current.id,
                      current.audioUrl,
                      1.0,
                      current.audioAltUrl
                    )
                  }
                  style={({ pressed }) => [
                    styles.audioPlayBtn,
                    { backgroundColor: theme.primary, opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <Volume2 size={20} color="#FFFFFF" />
                  <Text style={styles.audioPlayText}>Luister</Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    suraytAudio.playPronunciation(
                      current.id,
                      current.audioUrl,
                      0.75,
                      current.audioAltUrl
                    )
                  }
                  style={({ pressed }) => [
                    styles.audioSlowBtn,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.audioSlowText, { color: theme.textPrimary }]}>0.75x</Text>
                </Pressable>
              </View>
            )}
          </View>

          <View style={styles.optionsGrid}>
            {current.options.map((opt) => {
              const isSelected = selectedId === opt.id;
              const isOptCorrect = opt.id === current.correctOptionId;

              let borderColor = theme.border;
              let bgColor = theme.surfaceElevated;
              if (isAnswered && isOptCorrect) {
                borderColor = theme.success;
                bgColor = theme.oliveSoft;
              } else if (isAnswered && isSelected && !isOptCorrect) {
                borderColor = theme.error;
                bgColor = theme.primarySoft;
              }

              return (
                <Pressable
                  key={opt.id}
                  disabled={isAnswered}
                  onPress={() => handleSelect(opt.id)}
                  style={({ pressed }) => [
                    styles.optionCard,
                    {
                      backgroundColor: bgColor,
                      borderColor,
                      opacity: pressed && !isAnswered ? 0.8 : 1,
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
                  {Boolean(opt.sublabel) && (
                    <Text style={[styles.optionSub, { color: theme.textSecondary }]}>
                      {opt.sublabel}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>

          {isAnswered && (
            <View
              style={[
                styles.feedbackCard,
                {
                  backgroundColor: isCorrect ? theme.oliveSoft : theme.primarySoft,
                  borderColor: isCorrect ? theme.success : theme.error,
                },
              ]}
            >
              <View style={styles.feedbackHeader}>
                {isCorrect ? (
                  <CheckCircle2 size={18} color={theme.success} />
                ) : (
                  <XCircle size={18} color={theme.error} />
                )}
                <Text
                  style={[styles.feedbackTitle, { color: isCorrect ? theme.success : theme.error }]}
                >
                  {isCorrect ? "Goed!" : "Nog even oefenen"}
                </Text>
              </View>
              <Text style={[styles.feedbackText, { color: theme.textPrimary }]}>
                {current.explanationNl}
              </Text>
              <Pressable
                onPress={handleNext}
                style={({ pressed }) => [
                  styles.nextBtn,
                  {
                    backgroundColor: isCorrect ? theme.success : theme.primary,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Text style={styles.nextBtnText}>
                  {currentIndex + 1 >= questions.length ? "Bekijk resultaat" : "Volgende"}
                </Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  progressTrack: {
    flex: 1,
    height: 7,
    borderRadius: 4,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 4,
  },
  stepCounter: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
  },
  body: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 36,
  },
  placementBanner: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 14,
  },
  placementKicker: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 10,
    letterSpacing: 1,
  },
  placementSub: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    marginTop: 2,
  },
  promptTitle: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 20,
    textAlign: "center",
  },
  promptSub: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 13,
    textAlign: "center",
    marginTop: 4,
  },
  promptCard: {
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 22,
    paddingHorizontal: 18,
    alignItems: "center",
    marginTop: 18,
    marginBottom: 20,
    gap: 12,
  },
  promptSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 56,
    lineHeight: 82,
    paddingHorizontal: 12,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  audioControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  audioPlayBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 14,
  },
  audioPlayText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 14,
    color: "#FFFFFF",
  },
  audioSlowBtn: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  audioSlowText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
  },
  optionsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  optionCard: {
    width: "48%",
    borderRadius: 16,
    borderWidth: 1.5,
    paddingVertical: 18,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 88,
  },
  optionSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 38,
    lineHeight: 56,
    paddingHorizontal: 8,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  optionLatin: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 18,
  },
  optionSub: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    marginTop: 3,
  },
  feedbackCard: {
    marginTop: 18,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 8,
  },
  feedbackHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  feedbackTitle: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 15,
  },
  feedbackText: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 14,
    lineHeight: 20,
  },
  nextBtn: {
    marginTop: 6,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  nextBtnText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 14,
    color: "#FFFFFF",
  },
  summaryWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  awardCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  summaryTitle: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 22,
  },
  summarySub: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 14,
    textAlign: "center",
    marginTop: 6,
    marginBottom: 22,
  },
  statsRow: {
    flexDirection: "row",
    gap: 10,
    width: "100%",
    marginBottom: 24,
  },
  statCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 14,
    alignItems: "center",
  },
  statVal: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 18,
  },
  statLabel: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 11,
    marginTop: 2,
  },
  primaryBtn: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 14,
    paddingVertical: 14,
    marginBottom: 10,
  },
  primaryBtnText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 15,
    color: "#FFFFFF",
  },
  secondaryBtn: {
    width: "100%",
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 13,
    alignItems: "center",
  },
  secondaryBtnText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 14,
  },
  emptyWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    gap: 16,
  },
  emptyText: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 15,
    textAlign: "center",
  },
});
