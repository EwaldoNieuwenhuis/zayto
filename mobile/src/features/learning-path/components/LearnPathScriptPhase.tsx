import React, { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import {
  Award,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Lock,
  Play,
} from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../../theme/colors";
import { padSertoText, SURAYT_FONTS } from "../../../theme/typography";
import {
  ScriptLessonId,
  ScriptLessonStatusItem,
  ScriptPhaseSummary,
} from "../../alphabet/engine/scriptCurriculum";

interface LearnPathScriptPhaseProps {
  summary: ScriptPhaseSummary;
  showActiveHighlight: boolean;
  isPhaseExamActive: boolean;
  scriptMasteredCount: number;
  scriptTotalCount: number;
  onOpenScriptLesson: (lessonId: ScriptLessonId) => void;
  onOpenCompletedLesson: (item: ScriptLessonStatusItem) => void;
  onOpenPhaseExam: () => void;
  onOpenRemediation: () => void;
  onOpenPlacement: () => void;
}

/**
 * Roadmap section for Part 1 (Het Schrift / Fase 1) on the Learning Path.
 * Mirrors Part 2+ structure: S1..S5 nodes with round metadata, locks, and closing Fasetoets 1.
 * Transitions to a permanent "Schrift-fundament" anchor card only after Fasetoets 1 is passed.
 */
export const LearnPathScriptPhase: React.FC<LearnPathScriptPhaseProps> = ({
  summary,
  showActiveHighlight,
  isPhaseExamActive,
  scriptMasteredCount,
  scriptTotalCount,
  onOpenScriptLesson,
  onOpenCompletedLesson,
  onOpenPhaseExam,
  onOpenRemediation,
  onOpenPlacement,
}) => {
  const theme = useSuryoyeTheme();
  const isAnchorByDefault = summary.isPhaseFullyPassed;
  const [manualExpanded, setManualExpanded] = useState(false);

  const isExpanded = !isAnchorByDefault || manualExpanded;

  if (!isExpanded) {
    const scoreMeta = summary.phaseExamPassed
      ? `Fasetoets 1: ${summary.phaseExamBestScore ?? 100}%`
      : "Vrijgesteld via plaatsingstoets";
    const srsMeta =
      scriptTotalCount > 0 ? `, ${scriptMasteredCount}/${scriptTotalCount} tekens beheerst` : "";

    return (
      <View style={styles.anchorWrap}>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            setManualExpanded(true);
          }}
          style={({ pressed }) => [
            styles.anchorCard,
            {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.olive,
              opacity: pressed ? 0.86 : 1,
            },
          ]}
        >
          <View style={[styles.anchorIcon, { backgroundColor: theme.olive }]}>
            <Check size={14} color="#FFFFFF" strokeWidth={3} />
          </View>
          <View style={styles.anchorTextWrap}>
            <Text style={[styles.anchorTitle, { color: theme.textPrimary }]}>
              Schrift-fundament (Deel 1)
            </Text>
            <Text style={[styles.anchorSub, { color: theme.textSecondary }]} numberOfLines={1}>
              {scoreMeta}
              {srsMeta}
            </Text>
          </View>
          <ChevronDown size={18} color={theme.textMuted} />
        </Pressable>
      </View>
    );
  }

  const handleTapPhaseExam = () => {
    if (!summary.isPhaseExamUnlocked) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      Alert.alert(
        "Fasetoets 1 vergrendeld",
        `Rond eerst alle ${summary.totalCount} schriftlessen van Fase 1 af om Fasetoets 1 vrij te spelen.`
      );
      return;
    }
    if (summary.phaseExamNeedsRemediation) {
      onOpenRemediation();
      return;
    }
    onOpenPhaseExam();
  };

  return (
    <View style={styles.sectionWrap}>
      <View style={styles.headerBlock}>
        <Text style={[styles.partHeader, { color: theme.primary }]}>DEEL 1: HET SCHRIFT</Text>
        <View style={styles.phaseHeaderRow}>
          <Text style={[styles.phaseLabel, { color: theme.textMuted }]}>
            FASE 1: LETTERS & KLINKERS
          </Text>
          {isAnchorByDefault && (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setManualExpanded(false);
              }}
              hitSlop={8}
              style={styles.collapseBtn}
            >
              <Text style={[styles.collapseBtnText, { color: theme.textSecondary }]}>
                Inklappen
              </Text>
              <ChevronUp size={14} color={theme.textSecondary} />
            </Pressable>
          )}
        </View>

        {summary.isPlacementRelevant && (
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              onOpenPlacement();
            }}
            style={({ pressed }) => [
              styles.placementStrip,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text style={[styles.placementStripText, { color: theme.textSecondary }]}>
              Lees je al Serto?{" "}
              <Text style={[styles.placementStripLink, { color: theme.primary }]}>
                Doe de plaatsingstoets (24 vragen)
              </Text>
            </Text>
            <ChevronRight size={15} color={theme.primary} />
          </Pressable>
        )}
      </View>

      {summary.lessons.map((item, idx) => {
        const isFirst = idx === 0;
        const isPassed = item.state === "completed";
        const isActive = showActiveHighlight && item.state === "active" && !isPhaseExamActive;
        const isLocked = item.isLocked;

        const topLineColor = isFirst ? "transparent" : isPassed ? theme.olive : theme.border;
        const bottomLineColor = isPassed ? theme.olive : theme.border;

        const handlePressRow = () => {
          if (isLocked) {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            Alert.alert(
              "Les vergrendeld",
              "Rond eerst de vorige schriftles af om deze stap vrij te spelen."
            );
            return;
          }
          if (isPassed) {
            Haptics.selectionAsync();
            onOpenCompletedLesson(item);
            return;
          }
          onOpenScriptLesson(item.lesson.id);
        };

        return (
          <View key={item.lesson.id} style={styles.nodeRow}>
            <View style={styles.railCol}>
              <View style={[styles.railHalf, { backgroundColor: topLineColor }]} />
              {isActive ? (
                <View style={[styles.nodeActiveRing, { backgroundColor: theme.primarySoft }]}>
                  <View style={[styles.nodeActiveDot, { backgroundColor: theme.primary }]}>
                    <Text style={styles.nodeActiveNum}>S{item.lesson.order}</Text>
                  </View>
                </View>
              ) : isPassed ? (
                <View style={[styles.nodeDone, { backgroundColor: theme.olive }]}>
                  <Check size={13} color="#FFFFFF" strokeWidth={3} />
                </View>
              ) : (
                <View
                  style={[
                    styles.nodeIdle,
                    {
                      backgroundColor: isLocked ? theme.surface : theme.background,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  {isLocked ? (
                    <Lock size={11} color={theme.textMuted} />
                  ) : (
                    <Text style={[styles.nodeIdleNum, { color: theme.textMuted }]}>
                      S{item.lesson.order}
                    </Text>
                  )}
                </View>
              )}
              <View style={[styles.railHalf, { backgroundColor: bottomLineColor }]} />
            </View>

            <View style={styles.contentCol}>
              {isActive ? (
                <Pressable
                  onPress={handlePressRow}
                  style={({ pressed }) => [
                    styles.activeCardShell,
                    {
                      backgroundColor: theme.primary,
                      opacity: pressed ? 0.92 : 1,
                      transform: [{ scale: pressed ? 0.985 : 1 }],
                    },
                  ]}
                >
                  <View style={styles.activeTextWrap}>
                    <Text style={styles.activeTitle} numberOfLines={1}>
                      {item.lesson.dashboardTitleNl}
                    </Text>
                    <Text style={styles.activeSubtitle} numberOfLines={1}>
                      {item.lesson.roundMetaNl}
                    </Text>
                    <Text style={styles.activeSertoPreview} numberOfLines={1}>
                      {padSertoText(item.lesson.sertoPreview)}
                    </Text>
                  </View>
                  <View style={styles.playCircle}>
                    <Play size={18} color={theme.primary} fill={theme.primary} />
                  </View>
                </Pressable>
              ) : (
                <Pressable
                  onPress={handlePressRow}
                  style={({ pressed }) => [
                    styles.plainRow,
                    { opacity: pressed ? 0.65 : isLocked ? 0.65 : 1 },
                  ]}
                >
                  <View style={styles.plainTextWrap}>
                    <Text
                      style={[
                        styles.plainTitle,
                        {
                          color: isLocked
                            ? theme.textMuted
                            : isPassed
                              ? theme.textSecondary
                              : theme.textPrimary,
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {item.lesson.dashboardTitleNl}
                    </Text>
                    <Text style={[styles.plainSub, { color: theme.textMuted }]} numberOfLines={1}>
                      {item.lesson.roundMetaNl}
                    </Text>
                  </View>

                  {isPassed ? (
                    <Text style={[styles.tag, { color: theme.olive }]}>
                      {item.bestScore ?? 100}%
                    </Text>
                  ) : !isLocked && item.bestScore !== null ? (
                    <Text style={[styles.tag, { color: theme.primary }]}>{item.bestScore}%</Text>
                  ) : !isLocked ? (
                    <ChevronRight size={16} color={theme.textMuted} />
                  ) : null}
                </Pressable>
              )}
            </View>
          </View>
        );
      })}

      {/* Closing Phase 1 Exam Row (Fasetoets 1: Het Schrift) matching Part 2+ Phase Exams */}
      <View style={styles.nodeRow}>
        <View style={styles.railCol}>
          <View
            style={[
              styles.railHalf,
              { backgroundColor: summary.isCompleted ? theme.olive : theme.border },
            ]}
          />
          {isPhaseExamActive && showActiveHighlight ? (
            <View
              style={[
                styles.nodeActiveRing,
                {
                  backgroundColor: summary.phaseExamNeedsRemediation
                    ? theme.terracottaSoft
                    : theme.goldSoft,
                },
              ]}
            >
              <View
                style={[
                  styles.nodeActiveDot,
                  {
                    backgroundColor: summary.phaseExamNeedsRemediation
                      ? theme.terracotta
                      : theme.saffron,
                  },
                ]}
              >
                {summary.phaseExamNeedsRemediation ? (
                  <Lock size={12} color="#FFFFFF" />
                ) : (
                  <Award size={13} color="#231F1C" />
                )}
              </View>
            </View>
          ) : (
            <View
              style={[
                styles.nodeIdle,
                {
                  backgroundColor: summary.phaseExamPassed
                    ? theme.olive
                    : summary.isPhaseExamUnlocked
                      ? theme.saffron
                      : theme.background,
                  borderColor: summary.phaseExamPassed
                    ? theme.olive
                    : summary.isPhaseExamUnlocked
                      ? theme.saffron
                      : theme.border,
                },
              ]}
            >
              <Award
                size={13}
                color={
                  summary.phaseExamPassed
                    ? "#FFFFFF"
                    : summary.isPhaseExamUnlocked
                      ? "#231F1C"
                      : theme.textMuted
                }
              />
            </View>
          )}
          <View style={[styles.railHalf, { backgroundColor: "transparent" }]} />
        </View>

        <View style={styles.contentCol}>
          {isPhaseExamActive && showActiveHighlight ? (
            <Pressable
              onPress={handleTapPhaseExam}
              style={({ pressed }) => [
                styles.activeCardShell,
                {
                  backgroundColor: summary.phaseExamNeedsRemediation
                    ? theme.terracotta
                    : theme.saffron,
                  opacity: pressed ? 0.93 : 1,
                  transform: [{ scale: pressed ? 0.985 : 1 }],
                },
              ]}
            >
              <View style={styles.activeTextWrap}>
                <Text
                  style={[
                    styles.activeTitle,
                    { color: summary.phaseExamNeedsRemediation ? "#FFFFFF" : "#231F1C" },
                  ]}
                  numberOfLines={1}
                >
                  Fasetoets 1: Het Schrift
                </Text>
                <Text
                  style={[
                    styles.activeSubtitle,
                    {
                      color: summary.phaseExamNeedsRemediation
                        ? "rgba(255, 255, 255, 0.9)"
                        : "rgba(35, 31, 28, 0.8)",
                    },
                  ]}
                  numberOfLines={1}
                >
                  {summary.phaseExamNeedsRemediation
                    ? "5 fouten oefenen voor herkansing"
                    : "20 vragen, 4 pijlers → Ontgrendel Deel 2"}
                </Text>
              </View>
              <View
                style={[
                  styles.playCircle,
                  {
                    backgroundColor: summary.phaseExamNeedsRemediation ? "#FFFFFF" : "#231F1C",
                  },
                ]}
              >
                {summary.phaseExamNeedsRemediation ? (
                  <Lock size={17} color={theme.terracotta} />
                ) : (
                  <Award size={19} color="#FAF6F0" />
                )}
              </View>
            </Pressable>
          ) : (
            <Pressable
              onPress={handleTapPhaseExam}
              style={({ pressed }) => [
                styles.plainRow,
                { opacity: pressed ? 0.65 : summary.isPhaseExamUnlocked ? 1 : 0.65 },
              ]}
            >
              <Text
                style={[
                  styles.plainTitle,
                  {
                    color: summary.phaseExamPassed
                      ? theme.olive
                      : summary.isPhaseExamUnlocked
                        ? theme.textPrimary
                        : theme.textMuted,
                  },
                ]}
              >
                Fasetoets 1: Het Schrift
              </Text>
              {summary.phaseExamPassed ? (
                <Text style={[styles.tag, { color: theme.olive }]}>
                  {summary.phaseExamBestScore ?? 100}%
                </Text>
              ) : summary.phaseExamNeedsRemediation ? (
                <Text style={[styles.tag, { color: theme.terracotta }]}>Fouten</Text>
              ) : summary.isPhaseExamUnlocked ? (
                <Text style={[styles.tag, { color: theme.primary }]}>Start</Text>
              ) : (
                <View style={styles.phaseLockedMeta}>
                  <Lock size={11} color={theme.textMuted} />
                  <Text style={[styles.phaseMetaTag, { color: theme.textMuted }]}>20 vragen</Text>
                </View>
              )}
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  anchorWrap: { marginBottom: 16 },
  anchorCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 11,
    gap: 11,
  },
  anchorIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  anchorTextWrap: { flex: 1 },
  anchorTitle: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 14 },
  anchorSub: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 12, marginTop: 1 },
  sectionWrap: { marginBottom: 16 },
  headerBlock: { marginBottom: 8, gap: 4 },
  partHeader: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 11, letterSpacing: 1.2 },
  phaseHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingRight: 52,
  },
  phaseLabel: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 11, letterSpacing: 1.1 },
  collapseBtn: { flexDirection: "row", alignItems: "center", gap: 3 },
  collapseBtnText: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 12 },
  placementStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 6,
    gap: 8,
  },
  placementStripText: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 12, flex: 1 },
  placementStripLink: { fontFamily: SURAYT_FONTS.latinBold },
  nodeRow: { flexDirection: "row", alignItems: "stretch" },
  railCol: { width: 34, alignItems: "center", marginRight: 12 },
  railHalf: { flex: 1, width: 2 },
  nodeDone: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  nodeIdle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  nodeIdleNum: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 10 },
  nodeActiveRing: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  nodeActiveDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  nodeActiveNum: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 10, color: "#FFFFFF" },
  contentCol: { flex: 1, justifyContent: "center", paddingVertical: 4 },
  activeCardShell: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 18,
    marginVertical: 4,
    paddingVertical: 13,
    paddingHorizontal: 16,
    minHeight: 72,
    elevation: 3,
  },
  activeTextWrap: { flex: 1, paddingRight: 12 },
  activeTitle: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 16, color: "#FFFFFF" },
  activeSubtitle: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.88)",
    marginTop: 2,
  },
  activeSertoPreview: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 19,
    lineHeight: 28,
    color: "rgba(255, 255, 255, 0.94)",
    paddingHorizontal: 4,
    includeFontPadding: true,
    marginTop: 2,
  },
  playCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  plainRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 48,
    paddingVertical: 8,
    paddingRight: 6,
    gap: 8,
  },
  plainTextWrap: { flex: 1 },
  plainTitle: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 14 },
  plainSub: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 11, marginTop: 1 },
  tag: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 12, marginLeft: 8 },
  phaseLockedMeta: { flexDirection: "row", alignItems: "center", gap: 4 },
  phaseMetaTag: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 12 },
});
