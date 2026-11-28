import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  ShieldAlert,
  XCircle,
} from "lucide-react-native";
import { useSuryoyeTheme } from "../../../theme/colors";
import { padSertoText } from "../../../theme/typography";
import { ExamEvaluation } from "../../../engine/examEngine";
import {
  cleanLatinDisplay,
  cleanSertoDisplay,
} from "../../../engine/suraytLinguistics";

interface ExamReportViewProps {
  examTitle: string;
  evaluation: ExamEvaluation;
  abortReason: string | null;
  onStartRemediation: () => void;
  onBack: () => void;
}

export const ExamReportView: React.FC<ExamReportViewProps> = ({
  examTitle,
  evaluation,
  abortReason,
  onStartRemediation,
  onBack,
}) => {
  const theme = useSuryoyeTheme();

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
          {examTitle} · {evaluation.totalCorrect}/{evaluation.totalQuestions}{" "}
          goed ({evaluation.totalPct}%)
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
              <View
                style={[styles.pillarTrack, { backgroundColor: theme.surface }]}
              >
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

        {evaluation.missedQuestions.length > 0 && (
          <View
            style={[
              styles.missedCard,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
              },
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
                    <Text
                      style={[styles.missedNl, { color: theme.textPrimary }]}
                    >
                      {q.sentence.translationNl}
                    </Text>
                    <Text
                      style={[styles.missedLat, { color: theme.textSecondary }]}
                    >
                      {cleanLatinDisplay(q.sentence.suraytLat)}
                    </Text>
                  </View>
                ) : (
                  <>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[styles.missedNl, { color: theme.textPrimary }]}
                      >
                        {q.word.translationNl}
                      </Text>
                      <Text
                        style={[
                          styles.missedLat,
                          { color: theme.textSecondary },
                        ]}
                      >
                        {cleanLatinDisplay(q.word.suraytLat)}
                      </Text>
                    </View>
                    <Text
                      style={[styles.missedSerto, { color: theme.textPrimary }]}
                    >
                      {padSertoText(cleanSertoDisplay(q.word.suraytSerto))}
                    </Text>
                  </>
                )}
              </View>
            ))}
          </View>
        )}

        <View style={styles.reportActions}>
          {!evaluation.passed && (
            <Pressable
              onPress={onStartRemediation}
              style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
            >
              <Text style={styles.primaryBtnText}>
                Oefen mijn fouten (5 vragen)
              </Text>
              <ArrowRight size={18} color="#FFFFFF" />
            </Pressable>
          )}

          <Pressable
            onPress={onBack}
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
};

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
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
  reportTitle: { fontFamily: "NotoSans-Bold", fontSize: 24, textAlign: "center" },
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
  reasonText: { fontFamily: "NotoSans-Bold", fontSize: 13, flex: 1 },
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
  pillarRow: { marginBottom: 12 },
  pillarHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  pillarName: { fontFamily: "NotoSans-Bold", fontSize: 14 },
  pillarRight: { flexDirection: "row", alignItems: "center", gap: 6 },
  pillarPct: { fontFamily: "NotoSans-Bold", fontSize: 13 },
  pillarTrack: { height: 6, borderRadius: 999, overflow: "hidden" },
  pillarFill: { height: "100%", borderRadius: 999 },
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
  missedNl: { fontFamily: "NotoSans-Bold", fontSize: 14 },
  missedLat: { fontFamily: "NotoSans-Regular", fontSize: 13, marginTop: 2 },
  missedSerto: {
    fontFamily: "NotoSansSyriacWestern-Regular",
    fontSize: 24,
    lineHeight: 40,
    writingDirection: "rtl",
    includeFontPadding: true,
    paddingHorizontal: 8,
    flexShrink: 0,
  },
  reportActions: { width: "100%", gap: 10 },
  primaryBtn: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 15,
    borderRadius: 14,
  },
  primaryBtnText: { fontFamily: "NotoSans-Bold", fontSize: 15, color: "#FFFFFF" },
  secondaryBtn: {
    width: "100%",
    borderWidth: 1,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
  },
  secondaryBtnText: { fontFamily: "NotoSans-Bold", fontSize: 15 },
});
