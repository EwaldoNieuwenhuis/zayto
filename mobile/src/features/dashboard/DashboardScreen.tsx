import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { ArrowRight, BookOpen, CheckCircle2, Flame, Layers } from "lucide-react-native";
import { useSuryoyeTheme } from "../../theme/colors";
import { useAppStore } from "../../store/useAppStore";
import { getLevelProgress } from "../../engine/levels";
import { DualScriptText } from "../../components/typography/DualScriptText";
import { LevelBadge } from "../../components/suryoye-ui/LevelBadge";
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

  const { progress, breakdown, wordOfTheDay, scriptPhase } = useDashboardSnapshot();
  const levelProg = getLevelProgress(totalXp);
  const greeting = getTimeBasedSuraytGreeting();

  const dailyGoalReached = todayXp >= dailyGoalXp;
  const dueCount = breakdown.dueNowCount;
  const totalWordsLabel = breakdown.total > 0 ? breakdown.total.toLocaleString("nl-NL") : "—";
  const showScriptKickoff =
    progress.passedChaptersCount === 0 &&
    breakdown.learningCount + breakdown.reviewCount + breakdown.masteredCount === 0 &&
    !scriptPhase.isCompleted &&
    !scriptPhase.isSkipped &&
    Boolean(scriptPhase.activeLesson);

  const openLesson = async (lessonId: string, query?: string) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const suffix = query ? `?${query}` : "";
    router.push(`/lesson/${lessonId}${suffix}` as any);
  };

  const openExam = async (examKey: string) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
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

        {/* 2. Compact Course Progress Strip (Phase, chapters & exam milestone) */}
        <CourseProgressStrip progress={progress} onPress={openLearnPath} />

        {/* 2b. Optional Script Kickoff Card for Brand-New Learners */}
        {showScriptKickoff && scriptPhase.activeLesson && (
          <Pressable
            onPress={async () => {
              await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push(`/alphabet/lesson/${scriptPhase.activeLesson?.id}` as any);
            }}
            style={({ pressed }) => [
              styles.scriptKickoffCard,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.primary,
                opacity: pressed ? 0.9 : 1,
              },
            ]}
          >
            <View style={styles.scriptKickoffText}>
              <Text style={[styles.scriptKickoffKicker, { color: theme.primary }]}>
                AANBEVOLEN START · HET SCHRIFT ({scriptPhase.completedCount}/
                {scriptPhase.totalCount})
              </Text>
              <Text style={[styles.scriptKickoffTitle, { color: theme.textPrimary }]}>
                {scriptPhase.activeLesson.titleNl}
              </Text>
              <Text style={[styles.scriptKickoffSub, { color: theme.textSecondary }]}>
                {scriptPhase.activeLesson.subtitleNl}
              </Text>
            </View>
            <View style={[styles.scriptKickoffArrow, { backgroundColor: theme.primarySoft }]}>
              <ArrowRight size={18} color={theme.primary} />
            </View>
          </Pressable>
        )}

        {/* 3. Adaptive Primary Action Hero Card */}
        {progress.primaryAction && (
          <DashboardHeroCard
            action={progress.primaryAction}
            onOpenLesson={openLesson}
            onOpenExam={openExam}
            onOpenReview={openReview}
          />
        )}

        {/* 4. 2-Column Bento Grid (Review + Dictionary) */}
        <View style={styles.bentoRow}>
          <Pressable
            onPress={openReview}
            style={({ pressed }) => [
              styles.bentoTile,
              {
                backgroundColor: theme.oliveSoft,
                borderColor: theme.olive,
                opacity: pressed ? 0.9 : 1,
                transform: [{ scale: pressed ? 0.97 : 1 }],
              },
            ]}
          >
            <View style={[styles.bentoIconWrap, { backgroundColor: theme.olive }]}>
              {dueCount > 0 ? (
                <Layers size={18} color="#FFFFFF" />
              ) : (
                <CheckCircle2 size={18} color="#FFFFFF" />
              )}
            </View>

            <Text style={[styles.bentoMetric, { color: theme.textPrimary }]}>
              {dueCount > 0 ? dueCount : "Klaar"}
            </Text>
            <Text style={[styles.bentoTitle, { color: theme.textPrimary }]}>Oefenen</Text>
            <Text style={[styles.bentoSub, { color: theme.textSecondary }]}>
              {dueCount > 0 ? "woorden klaar" : "Flashcards"}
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

            <Text style={[styles.bentoMetric, { color: theme.textPrimary }]}>
              {totalWordsLabel}
            </Text>
            <Text style={[styles.bentoTitle, { color: theme.textPrimary }]}>Woordenboek</Text>
            <Text style={[styles.bentoSub, { color: theme.textSecondary }]}>Zoek & luister</Text>
          </Pressable>
        </View>

        {/* 5. Word of the Day — Audio Spotlight Card */}
        {wordOfTheDay && <WordOfTheDayCard word={wordOfTheDay} />}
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
    alignItems: "center",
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
  scriptKickoffCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 14,
    marginBottom: 12,
    gap: 12,
  },
  scriptKickoffText: { flex: 1 },
  scriptKickoffKicker: {
    fontFamily: "NotoSans-Bold",
    fontSize: 10,
    letterSpacing: 0.9,
  },
  scriptKickoffTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 16,
    marginTop: 2,
  },
  scriptKickoffSub: {
    fontFamily: "NotoSans-Regular",
    fontSize: 12,
    marginTop: 2,
  },
  scriptKickoffArrow: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
});
