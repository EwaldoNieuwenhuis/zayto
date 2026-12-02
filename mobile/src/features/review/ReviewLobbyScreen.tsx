import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Layers,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react-native";
import { useSuryoyeTheme } from "../../theme/colors";
import { useAppStore } from "../../store/useAppStore";
import {
  analyticsRepository,
  examRepository,
  studyContentRepository,
  VocabularyBreakdown,
} from "../../core/db/repositories";
import { syncUserStatsFromDb } from "../../engine/tracker";
import { resolveScriptPhaseSummary } from "../alphabet/engine/scriptCurriculum";
import { SCRIPT_PHASE_EXAM_KEY } from "../alphabet/engine/scriptExamEngine";
import { ReviewEmptyStateCard } from "./components/ReviewEmptyStateCard";
import { buildReviewLobbyViewModel } from "./reviewLobbyModel";

interface ReviewLobbyState {
  breakdown: VocabularyBreakdown;
  struggleCount: number;
  isScriptPhasePending: boolean;
}

function readReviewLobbyState(): ReviewLobbyState {
  const breakdown = analyticsRepository.getVocabularyBreakdown();
  const struggleCount = analyticsRepository.getStruggleWords(10).length;
  const examResults = examRepository.getAllResults();
  const scriptPhase = resolveScriptPhaseSummary(
    studyContentRepository.getScriptLessonProgress(),
    studyContentRepository.isScriptPhaseSkipped(),
    examResults[SCRIPT_PHASE_EXAM_KEY] ?? null
  );
  return {
    breakdown,
    struggleCount,
    isScriptPhasePending: !scriptPhase.isCompleted,
  };
}

export default function ReviewLobbyScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();

  const reviewSilentMode = useAppStore((s) => s.reviewSilentMode);
  const setReviewSilentMode = useAppStore((s) => s.setReviewSilentMode);

  const [state, setState] = useState<ReviewLobbyState>(() => readReviewLobbyState());

  useFocusEffect(
    useCallback(() => {
      try {
        syncUserStatsFromDb();
      } catch {
        // Ignore transient sync errors
      }
      setState(readReviewLobbyState());
    }, [])
  );

  const dueCount = state.breakdown.dueNowCount;
  const learnedCount =
    state.breakdown.learningCount + state.breakdown.reviewCount + state.breakdown.masteredCount;
  const roundSize = Math.min(10, dueCount > 0 ? dueCount : learnedCount);
  const vm = buildReviewLobbyViewModel({
    dueCount,
    learnedCount,
    isScriptPhasePending: state.isScriptPhasePending,
  });

  const startSession = async (mode: "due" | "early" | "struggle") => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const silentParam = reviewSilentMode ? "1" : "0";
    router.push(`/review-session?mode=${mode}&silent=${silentParam}` as any);
  };

  const toggleSilentMode = async () => {
    await Haptics.selectionAsync();
    setReviewSilentMode(!reviewSilentMode);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={["top"]}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          vm.isEmptyState && styles.scrollContentEmpty,
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <View style={styles.headerTitleWrap}>
            <Text style={[styles.screenTitle, { color: theme.textPrimary }]}>Oefenen</Text>
            <Text style={[styles.screenSubtitle, { color: theme.textSecondary }]}>
              {vm.headerSubtitle}
            </Text>
          </View>

          {vm.showSoundToggle && (
            <Pressable
              onPress={toggleSilentMode}
              accessibilityRole="switch"
              accessibilityState={{ checked: !reviewSilentMode }}
              style={({ pressed }) => [
                styles.soundToggle,
                {
                  backgroundColor: reviewSilentMode ? theme.surface : theme.primarySoft,
                  borderColor: reviewSilentMode ? theme.border : theme.primary,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              {reviewSilentMode ? (
                <VolumeX size={15} color={theme.textSecondary} />
              ) : (
                <Volume2 size={15} color={theme.primary} />
              )}
              <Text
                style={[
                  styles.soundToggleText,
                  { color: reviewSilentMode ? theme.textSecondary : theme.primary },
                ]}
              >
                {reviewSilentMode ? "Stil oefenen" : "Geluid aan"}
              </Text>
            </Pressable>
          )}
        </View>

        {dueCount > 0 ? (
          <View
            style={[styles.heroCard, { backgroundColor: theme.olive, shadowColor: theme.olive }]}
          >
            <View style={styles.heroTopRow}>
              <View style={styles.kickerRow}>
                <Layers size={14} color="#FFFFFF" />
                <Text style={styles.heroKicker}>KLAAR VOOR HERHALING</Text>
              </View>
              <View style={styles.heroPill}>
                <Text style={styles.heroPillText}>{dueCount} open</Text>
              </View>
            </View>

            <Text style={styles.heroTitle}>
              {roundSize} {roundSize === 1 ? "woord" : "woorden"} oefenen
            </Text>
            <Text style={styles.heroBody}>
              Korte ronde van maximaal 10 kaarten uit je geleerde woorden. Je kunt op elk moment
              veilig stoppen.
            </Text>

            <Pressable
              onPress={() => startSession("due")}
              style={({ pressed }) => [styles.heroCtaBtn, { opacity: pressed ? 0.92 : 1 }]}
            >
              <Text style={[styles.heroCtaText, { color: theme.olive }]}>Start oefening</Text>
              <ArrowRight size={16} color={theme.olive} />
            </Pressable>
          </View>
        ) : learnedCount > 0 ? (
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
          >
            <View style={[styles.iconCircle, { backgroundColor: theme.oliveSoft }]}>
              <CheckCircle2 size={30} color={theme.olive} />
            </View>
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
              Helemaal bijgewerkt voor vandaag
            </Text>
            <Text style={[styles.cardBody, { color: theme.textSecondary }]}>
              Al je {learnedCount} geleerde woorden zitten fris in je geheugen. Wil je toch een kort
              rondje extra oefenen?
            </Text>

            <Pressable
              onPress={() => startSession("early")}
              style={({ pressed }) => [
                styles.primaryBtn,
                { backgroundColor: theme.olive, opacity: pressed ? 0.92 : 1 },
              ]}
            >
              <RotateCcw size={16} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>
                Vroeg herhalen ({roundSize} {roundSize === 1 ? "woord" : "woorden"})
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.emptyCenterWrap}>
            <ReviewEmptyStateCard
              copy={vm.emptyCopy}
              onGoToLearnPath={async () => {
                await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push("/(tabs)/learn" as any);
              }}
            />
          </View>
        )}

        {state.struggleCount > 0 && (
          <Pressable
            onPress={() => startSession("struggle")}
            style={({ pressed }) => [
              styles.struggleCard,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
                opacity: pressed ? 0.88 : 1,
              },
            ]}
          >
            <View style={[styles.struggleIcon, { backgroundColor: theme.terracottaSoft }]}>
              <AlertCircle size={18} color={theme.terracotta} />
            </View>
            <View style={styles.struggleTextWrap}>
              <Text style={[styles.struggleTitle, { color: theme.textPrimary }]}>
                Moeilijke woorden ({state.struggleCount})
              </Text>
              <Text style={[styles.struggleSub, { color: theme.textSecondary }]}>
                Gericht oefenen op woorden waar je eerder fouten mee maakte
              </Text>
            </View>
            <ArrowRight size={17} color={theme.textMuted} />
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  scrollContent: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 32,
  },
  scrollContentEmpty: {
    flexGrow: 1,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 18,
    gap: 10,
  },
  headerTitleWrap: {
    flex: 1,
    flexShrink: 1,
  },
  screenTitle: { fontFamily: "NotoSans-Bold", fontSize: 24 },
  screenSubtitle: {
    fontFamily: "NotoSans-Regular",
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  emptyCenterWrap: {
    flex: 1,
    justifyContent: "center",
    paddingBottom: 48,
  },
  soundToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  soundToggleText: { fontFamily: "NotoSans-Bold", fontSize: 12 },
  heroCard: {
    borderRadius: 22,
    padding: 20,
    marginBottom: 14,
    elevation: 4,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
  },
  heroTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
    gap: 8,
  },
  kickerRow: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  heroKicker: {
    fontFamily: "NotoSans-Bold",
    fontSize: 11,
    letterSpacing: 1.1,
    color: "rgba(255, 255, 255, 0.85)",
  },
  heroPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
  },
  heroPillText: { fontFamily: "NotoSans-Bold", fontSize: 12, color: "#FFFFFF" },
  heroTitle: { fontFamily: "NotoSans-Bold", fontSize: 22, color: "#FFFFFF", marginBottom: 6 },
  heroBody: {
    fontFamily: "NotoSans-Regular",
    fontSize: 13,
    lineHeight: 20,
    color: "rgba(255, 255, 255, 0.88)",
    marginBottom: 18,
  },
  heroCtaBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderRadius: 14,
    gap: 8,
  },
  heroCtaText: { fontFamily: "NotoSans-Bold", fontSize: 15 },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 22,
    alignItems: "center",
    marginBottom: 14,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  cardTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 19,
    textAlign: "center",
    marginBottom: 8,
  },
  cardBody: {
    fontFamily: "NotoSans-Regular",
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginBottom: 20,
  },
  primaryBtn: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 14,
  },
  primaryBtnText: { fontFamily: "NotoSans-Bold", fontSize: 15, color: "#FFFFFF" },
  struggleCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 18,
    borderWidth: 1,
    padding: 15,
    gap: 12,
  },
  struggleIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  struggleTextWrap: { flex: 1, flexShrink: 1 },
  struggleTitle: { fontFamily: "NotoSans-Bold", fontSize: 15 },
  struggleSub: { fontFamily: "NotoSans-Regular", fontSize: 12, marginTop: 2, lineHeight: 17 },
});
