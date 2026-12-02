import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowRight, CheckCircle2, Flame, Sparkles } from "lucide-react-native";
import { useSuryoyeTheme } from "../../../theme/colors";
import { useAppStore } from "../../../store/useAppStore";
import { ReviewSessionMode } from "../hooks/useReviewSessionController";

interface ReviewSummaryViewProps {
  mode: ReviewSessionMode;
  cardCount: number;
  accuracy: number;
  sessionXp: number;
  remainingDueCount: number;
  onNextRound: () => void;
  onFinish: () => void;
}

export const ReviewSummaryView: React.FC<ReviewSummaryViewProps> = ({
  mode,
  cardCount,
  accuracy,
  sessionXp,
  remainingDueCount,
  onNextRound,
  onFinish,
}) => {
  const theme = useSuryoyeTheme();
  const todayXp = useAppStore((s) => s.todayXp);
  const dailyGoalXp = useAppStore((s) => s.dailyGoalXp);
  const currentStreak = useAppStore((s) => s.currentStreak);

  const dailyPct = Math.min(100, Math.round((todayXp / Math.max(1, dailyGoalXp)) * 100));
  const dailyGoalReached = todayXp >= dailyGoalXp;
  const allDueFinished = mode === "due" && remainingDueCount === 0;
  const canContinueDue = mode === "due" && remainingDueCount > 0;

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.background }]}
      edges={["top", "bottom"]}
    >
      <View style={styles.wrapper}>
        <View style={[styles.badge, { backgroundColor: theme.oliveSoft }]}>
          {allDueFinished ? (
            <CheckCircle2 size={38} color={theme.olive} />
          ) : (
            <Sparkles size={38} color={theme.olive} />
          )}
        </View>

        <Text style={[styles.title, { color: theme.textPrimary }]}>
          {allDueFinished ? "Helemaal bijgewerkt!" : "Ronde voltooid!"}
        </Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          {canContinueDue
            ? `Nog ${remainingDueCount} ${remainingDueCount === 1 ? "woord" : "woorden"} klaar voor vandaag`
            : mode === "struggle"
              ? "Je moeilijke woorden zijn weer versterkt."
              : "Je geheugen is weer aangescherpt voor vandaag."}
        </Text>

        <View style={styles.kpiRow}>
          <View
            style={[
              styles.kpiBox,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.kpiNum, { color: theme.olive }]}>{cardCount}</Text>
            <Text style={[styles.kpiLabel, { color: theme.textSecondary }]}>Woorden</Text>
          </View>

          <View
            style={[
              styles.kpiBox,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.kpiNum, { color: theme.primary }]}>{accuracy}%</Text>
            <Text style={[styles.kpiLabel, { color: theme.textSecondary }]}>Goed</Text>
          </View>

          <View
            style={[
              styles.kpiBox,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.kpiNum, { color: theme.saffron }]}>+{sessionXp}</Text>
            <Text style={[styles.kpiLabel, { color: theme.textSecondary }]}>XP</Text>
          </View>
        </View>

        <View
          style={[
            styles.goalCard,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
          ]}
        >
          <View style={styles.goalHeader}>
            <View style={styles.goalLeft}>
              <Flame
                size={15}
                color={dailyGoalReached ? theme.olive : theme.saffron}
                fill={dailyGoalReached ? theme.olive : theme.saffron}
              />
              <Text style={[styles.goalTitle, { color: theme.textPrimary }]}>
                Dagdoel ({currentStreak}d streak)
              </Text>
            </View>
            <Text style={[styles.goalMeta, { color: theme.textSecondary }]}>
              {todayXp} / {dailyGoalXp} XP
            </Text>
          </View>
          <View style={[styles.goalTrack, { backgroundColor: theme.surface }]}>
            <View
              style={[
                styles.goalFill,
                {
                  width: `${Math.max(dailyPct, todayXp > 0 ? 5 : 0)}%`,
                  backgroundColor: dailyGoalReached ? theme.olive : theme.saffron,
                },
              ]}
            />
          </View>
        </View>

        <View style={styles.actions}>
          {canContinueDue ? (
            <>
              <Pressable
                onPress={onNextRound}
                style={[styles.primaryBtn, { backgroundColor: theme.olive }]}
              >
                <Text style={styles.primaryBtnText}>
                  Nog een ronde ({Math.min(10, remainingDueCount)})
                </Text>
                <ArrowRight size={18} color="#FFFFFF" />
              </Pressable>
              <Pressable
                onPress={onFinish}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.secondaryBtnText, { color: theme.textPrimary }]}>Klaar</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Pressable
                onPress={onFinish}
                style={[styles.primaryBtn, { backgroundColor: theme.olive }]}
              >
                <Text style={styles.primaryBtnText}>Klaar</Text>
              </Pressable>
              {mode === "early" && (
                <Pressable
                  onPress={onNextRound}
                  style={[
                    styles.secondaryBtn,
                    { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.secondaryBtnText, { color: theme.textPrimary }]}>
                    Nog een rondje
                  </Text>
                </Pressable>
              )}
            </>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  wrapper: {
    flex: 1,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  badge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  title: { fontFamily: "NotoSans-Bold", fontSize: 25, textAlign: "center" },
  subtitle: {
    fontFamily: "NotoSans-Regular",
    fontSize: 14,
    textAlign: "center",
    marginTop: 6,
    marginBottom: 22,
  },
  kpiRow: { flexDirection: "row", gap: 10, width: "100%", marginBottom: 14 },
  kpiBox: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 15,
    alignItems: "center",
  },
  kpiNum: { fontFamily: "NotoSans-Bold", fontSize: 22 },
  kpiLabel: { fontFamily: "NotoSans-Regular", fontSize: 12, marginTop: 2 },
  goalCard: {
    width: "100%",
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 22,
  },
  goalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  goalLeft: { flexDirection: "row", alignItems: "center", gap: 6 },
  goalTitle: { fontFamily: "NotoSans-Bold", fontSize: 13 },
  goalMeta: { fontFamily: "NotoSans-Bold", fontSize: 12 },
  goalTrack: { height: 7, borderRadius: 999, overflow: "hidden" },
  goalFill: { height: "100%", borderRadius: 999 },
  actions: { width: "100%", gap: 10 },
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
});
