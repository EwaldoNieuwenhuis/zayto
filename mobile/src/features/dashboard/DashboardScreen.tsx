import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { BookOpen, CheckCircle2, ChevronRight, Flame, Layers } from "lucide-react-native";
import { useSuryoyeTheme } from "../../theme/colors";
import { useAppStore } from "../../store/useAppStore";
import { getLevelProgress } from "../../engine/levels";
import { DualScriptText } from "../../components/typography/DualScriptText";
import { LevelBadge } from "../../components/suryoye-ui/LevelBadge";
import { ScriptLessonId } from "../alphabet/engine/scriptCurriculum";
import { WordOfTheDayCard } from "./components/WordOfTheDayCard";
import { CourseProgressStrip } from "./components/CourseProgressStrip";
import { DashboardHeroCard } from "./components/DashboardHeroCard";
import { useDashboardSnapshot } from "./hooks/useDashboardSnapshot";

function getTimeBasedSuraytGreeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) {
    return {
      serto: "ܒܪܺܝܟ݂ ܨܰܦܪܐ",
      latin: "Brix ṣafro",
      nl: "Goedemorgen",
    };
  }
  if (hour >= 18 || hour < 5) {
    return {
      serto: "ܒܪܺܝܟ݂ ܪܰܡܫܐ",
      latin: "Brix ramšo",
      nl: "Goedenavond",
    };
  }
  return {
    serto: "ܫܠܳܡܐ ܥܰܠܽܘܟ݂",
    latin: "Šlomo ʻalux",
    nl: "Welkom terug",
  };
}

export default function DashboardScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();

  const totalXp = useAppStore((s) => s.totalXp);
  const todayXp = useAppStore((s) => s.todayXp);
  const dailyGoalXp = useAppStore((s) => s.dailyGoalXp);
  const currentStreak = useAppStore((s) => s.currentStreak);

  const { progress, breakdown, dictionaryWordCount, wordOfTheDay, scriptPhase } =
    useDashboardSnapshot();
  const levelProg = getLevelProgress(totalXp);
  const greeting = getTimeBasedSuraytGreeting();

  const dailyGoalReached = todayXp >= dailyGoalXp;
  const dueCount = breakdown.dueNowCount;
  const totalLearned = breakdown.learningCount + breakdown.reviewCount + breakdown.masteredCount;
  const totalWordsLabel =
    dictionaryWordCount > 0 ? dictionaryWordCount.toLocaleString("nl-NL") : null;
  const showWordOfTheDay =
    Boolean(wordOfTheDay) &&
    (totalLearned > 0 || scriptPhase.completedCount > 0 || scriptPhase.isSkipped);
  const isBrandNewScriptLearner =
    scriptPhase.completedCount === 0 && !scriptPhase.isSkipped && totalLearned === 0;

  const openLesson = async (lessonId: string, query?: string) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const suffix = query ? `?${query}` : "";
    router.push(`/lesson/${lessonId}${suffix}` as any);
  };

  const openScriptLesson = async (lessonId: ScriptLessonId) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push(`/alphabet/lesson/${lessonId}` as any);
  };

  const openScriptPlacement = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push("/alphabet/exam?mode=placement" as any);
  };

  const openExam = async (examKey: string) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (examKey === "phase_script") {
      router.push("/alphabet/exam?mode=phase" as any);
      return;
    }
    router.push(`/exam/${examKey}` as any);
  };

  const openLearnPath = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push("/(tabs)/learn" as any);
  };

  const openReview = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push("/(tabs)/review" as any);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* 1. Compact Top Header: Greeting + Streak & Level Badge */}
        <View style={styles.heroHeader}>
          <View style={styles.greetingWrap}>
            <Text style={[styles.greetingNl, { color: theme.textMuted }]}>
              {greeting.nl.toUpperCase()}
            </Text>
            <DualScriptText
              serto={greeting.serto}
              latin={greeting.latin}
              variant="xl"
              bold
              forceMode={isBrandNewScriptLearner ? "latin_only" : undefined}
              interactiveToggle
            />
          </View>

          <View style={styles.headerPills}>
            <View
              style={[
                styles.statPill,
                {
                  backgroundColor: dailyGoalReached ? theme.oliveSoft : theme.goldSoft,
                  borderColor: dailyGoalReached ? theme.olive : theme.gold,
                },
              ]}
            >
              <Flame
                size={15}
                color={dailyGoalReached ? theme.olive : theme.saffron}
                fill={dailyGoalReached ? theme.olive : theme.saffron}
              />
              <Text style={[styles.statPillText, { color: theme.textPrimary }]}>
                {currentStreak}
              </Text>
            </View>

            <View
              style={[
                styles.statPill,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: levelProg.tier.primaryColor,
                  paddingLeft: 4,
                  paddingRight: 10,
                  paddingVertical: 3,
                },
              ]}
            >
              <LevelBadge tier={levelProg.tier} size={24} />
              <Text style={[styles.statPillText, { color: theme.textPrimary }]}>
                Lvl {levelProg.level}
              </Text>
            </View>
          </View>
        </View>

        {/* 2. Compact Course Progress Strip (Part 1 Script or Active Phase) */}
        <CourseProgressStrip progress={progress} onPress={openLearnPath} />

        {/* 3. Adaptive Primary Action Hero Card */}
        {progress.primaryAction && (
          <DashboardHeroCard
            action={progress.primaryAction}
            onOpenLesson={openLesson}
            onOpenExam={openExam}
            onOpenReview={openReview}
            onOpenScriptLesson={openScriptLesson}
          />
        )}

        {/* 3b. Standalone Placement Check Button for Experienced Readers */}
        {scriptPhase.isPlacementRelevant && progress.primaryAction?.kind === "script_lesson" && (
          <Pressable
            onPress={openScriptPlacement}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.placementCard,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
                opacity: pressed ? 0.86 : 1,
              },
            ]}
          >
            <Text
              style={[styles.placementPrompt, { color: theme.textSecondary }]}
              numberOfLines={1}
            >
              Kun je het schrift al lezen?
            </Text>
            <View style={styles.placementAction}>
              <Text style={[styles.placementActionText, { color: theme.primary }]}>
                Doe leestest
              </Text>
              <ChevronRight size={15} color={theme.primary} />
            </View>
          </Pressable>
        )}

        {/* 4. 2-Column Bento Grid (Review + Dictionary) */}
        <View style={styles.bentoRow}>
          <Pressable
            onPress={openReview}
            style={({ pressed }) => [
              styles.bentoTile,
              {
                backgroundColor: totalLearned === 0 ? theme.surfaceElevated : theme.oliveSoft,
                borderColor: totalLearned === 0 ? theme.border : theme.olive,
                opacity: pressed ? 0.9 : 1,
                transform: [{ scale: pressed ? 0.97 : 1 }],
              },
            ]}
          >
            <View
              style={[
                styles.bentoIconWrap,
                { backgroundColor: totalLearned === 0 ? theme.surface : theme.olive },
              ]}
            >
              {totalLearned === 0 || dueCount > 0 ? (
                <Layers size={18} color={totalLearned === 0 ? theme.textMuted : "#FFFFFF"} />
              ) : (
                <CheckCircle2 size={18} color="#FFFFFF" />
              )}
            </View>

            {totalLearned > 0 && (
              <Text style={[styles.bentoMetric, { color: theme.textPrimary }]}>
                {dueCount > 0 ? dueCount : "Klaar"}
              </Text>
            )}
            <Text style={[styles.bentoTitle, { color: theme.textPrimary }]}>Oefenen</Text>
            <Text style={[styles.bentoSub, { color: theme.textSecondary }]}>
              {totalLearned === 0
                ? "Beschikbaar na les 1"
                : dueCount > 0
                  ? "woorden klaar"
                  : "Alles bijgewerkt"}
            </Text>
          </Pressable>

          <Pressable
            onPress={async () => {
              await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push("/(tabs)/dictionary" as any);
            }}
            style={({ pressed }) => [
              styles.bentoTile,
              {
                backgroundColor: theme.goldSoft,
                borderColor: theme.gold,
                opacity: pressed ? 0.9 : 1,
                transform: [{ scale: pressed ? 0.97 : 1 }],
              },
            ]}
          >
            <View style={[styles.bentoIconWrap, { backgroundColor: theme.saffron }]}>
              <BookOpen size={18} color="#FFFFFF" />
            </View>

            {totalWordsLabel && (
              <Text style={[styles.bentoMetric, { color: theme.textPrimary }]}>
                {totalWordsLabel}
              </Text>
            )}
            <Text style={[styles.bentoTitle, { color: theme.textPrimary }]}>Woordenboek</Text>
            <Text style={[styles.bentoSub, { color: theme.textSecondary }]}>Zoek & luister</Text>
          </Pressable>
        </View>

        {/* 5. Word of the Day — Audio Spotlight Card (unlocked after first milestone) */}
        {showWordOfTheDay && wordOfTheDay && <WordOfTheDayCard word={wordOfTheDay} />}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 28,
  },
  heroHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  greetingWrap: {
    flex: 1,
    paddingRight: 10,
  },
  greetingNl: {
    fontFamily: "NotoSans-Bold",
    fontSize: 11,
    letterSpacing: 1.1,
    marginBottom: 2,
  },
  headerPills: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  statPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    gap: 5,
  },
  statPillText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 13,
  },
  bentoRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 14,
  },
  bentoTile: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    padding: 15,
  },
  bentoIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  bentoMetric: {
    fontFamily: "NotoSans-Bold",
    fontSize: 22,
    marginBottom: 2,
  },
  bentoTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 14,
  },
  bentoSub: {
    fontFamily: "NotoSans-Regular",
    fontSize: 12,
    marginTop: 2,
  },
  placementCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 14,
    gap: 8,
  },
  placementPrompt: {
    fontFamily: "NotoSans-Regular",
    fontSize: 13,
    flexShrink: 1,
  },
  placementAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    flexShrink: 0,
  },
  placementActionText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 13,
  },
});
