import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowRight, Sparkles } from "lucide-react-native";
import { useSuryoyeTheme } from "../../../theme/colors";
import { LessonRoundData } from "../../../core/db/repositories";

interface LessonSummaryViewProps {
  roundData: LessonRoundData;
  isRemediationMode: boolean;
  isRefreshMode: boolean;
  examKey?: string;
  accuracy: number;
  sessionXp: number;
  onNextRound: () => void;
  onReturnToExam: () => void;
  onBack: () => void;
}

export const LessonSummaryView: React.FC<LessonSummaryViewProps> = ({
  roundData,
  isRemediationMode,
  isRefreshMode,
  examKey,
  accuracy,
  sessionXp,
  onNextRound,
  onReturnToExam,
  onBack,
}) => {
  const theme = useSuryoyeTheme();

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.background }]}
      edges={["top", "bottom"]}
    >
      <View style={styles.completeWrapper}>
        <View
          style={[styles.completeBadge, { backgroundColor: theme.oliveSoft }]}
        >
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
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
              },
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
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
              },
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
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
              },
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
              onPress={onReturnToExam}
              style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
            >
              <Text style={styles.primaryBtnText}>Terug naar toets</Text>
              <ArrowRight size={18} color="#FFFFFF" />
            </Pressable>
          ) : (
            <Pressable
              onPress={onNextRound}
              style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
            >
              <Text style={styles.primaryBtnText}>
                {isRefreshMode ? "Nog een keer opfrissen" : "Volgende ronde"}
              </Text>
              <ArrowRight size={18} color="#FFFFFF" />
            </Pressable>
          )}

          <Pressable
            onPress={onBack}
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
              },
            ]}
          >
            <Text
              style={[styles.secondaryBtnText, { color: theme.textPrimary }]}
            >
              Terug naar Leerpad
            </Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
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
    marginBottom: 16,
  },
  completeTitle: { fontFamily: "NotoSans-Bold", fontSize: 26, textAlign: "center" },
  completeSub: {
    fontFamily: "NotoSans-Regular",
    fontSize: 14,
    textAlign: "center",
    marginTop: 6,
    marginBottom: 24,
  },
  summaryRow: { flexDirection: "row", gap: 10, width: "100%", marginBottom: 28 },
  summaryBox: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 16,
    alignItems: "center",
  },
  summaryNum: { fontFamily: "NotoSans-Bold", fontSize: 22 },
  summaryLbl: { fontFamily: "NotoSans-Regular", fontSize: 12, marginTop: 2 },
  completeActions: { width: "100%", gap: 10 },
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
