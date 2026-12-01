import React, { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { Check, ChevronDown, ChevronRight, ChevronUp, Lock, Play } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../../theme/colors";
import { SURAYT_FONTS } from "../../../theme/typography";
import { ScriptLessonId, ScriptPhaseSummary } from "../../alphabet/engine/scriptCurriculum";

interface LearnPathScriptPhaseProps {
  summary: ScriptPhaseSummary;
  onOpenScriptLesson: (lessonId: ScriptLessonId) => void;
  onOpenPlacement: () => void;
}

/**
 * Pure roadmap section for Part 1 (Het Schrift) on the Learning Path.
 * Collapses into a compact summary strip once completed or passed via placement check.
 */
export const LearnPathScriptPhase: React.FC<LearnPathScriptPhaseProps> = ({
  summary,
  onOpenScriptLesson,
  onOpenPlacement,
}) => {
  const theme = useSuryoyeTheme();
  const isCollapsedByDefault = summary.isCompleted || summary.isSkipped;
  const [manualExpanded, setManualExpanded] = useState(false);

  const isExpanded = !isCollapsedByDefault || manualExpanded;

  if (!isExpanded) {
    return (
      <View style={styles.collapsedWrap}>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            setManualExpanded(true);
          }}
          style={({ pressed }) => [
            styles.collapsedCard,
            {
              backgroundColor: theme.surfaceElevated,
              borderColor: summary.isCompleted ? theme.olive : theme.border,
              opacity: pressed ? 0.86 : 1,
            },
          ]}
        >
          <View
            style={[
              styles.collapsedIcon,
              { backgroundColor: summary.isCompleted ? theme.olive : theme.primarySoft },
            ]}
          >
            <Check size={14} color={summary.isCompleted ? "#FFFFFF" : theme.primary} strokeWidth={3} />
          </View>
          <View style={styles.collapsedTextWrap}>
            <Text style={[styles.collapsedTitle, { color: theme.textPrimary }]}>
              Deel 1 · Het Schrift
            </Text>
            <Text style={[styles.collapsedSub, { color: theme.textSecondary }]}>
              {summary.isCompleted
                ? `${summary.completedCount}/${summary.totalCount} lessen behaald`
                : `Vrijgesteld via leestest · ${summary.completedCount}/${summary.totalCount} behaald`}
            </Text>
          </View>
          <ChevronDown size={18} color={theme.textMuted} />
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.sectionWrap}>
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <Text style={[styles.partHeader, { color: theme.primary }]}>DEEL 1 · HET SCHRIFT</Text>
          <Text style={[styles.phaseLabel, { color: theme.textMuted }]}>
            FASE 1 · LETTERS & KLINKERS
          </Text>
        </View>

        <View style={styles.headerActions}>
          {isCollapsedByDefault ? (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setManualExpanded(false);
              }}
              hitSlop={8}
              style={styles.headerLinkBtn}
            >
              <Text style={[styles.headerLinkText, { color: theme.textSecondary }]}>Inklappen</Text>
              <ChevronUp size={14} color={theme.textSecondary} />
            </Pressable>
          ) : (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                onOpenPlacement();
              }}
              hitSlop={6}
              style={({ pressed }) => [
                styles.placementPill,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <Text style={[styles.placementPillText, { color: theme.primary }]}>Leestest</Text>
            </Pressable>
          )}
        </View>
      </View>

      {summary.lessons.map((item, idx) => {
        const isFirst = idx === 0;
        const isPassed = item.state === "completed";
        const isActive = item.state === "active";
        const isLocked = item.isLocked;

        const topLineColor = isFirst ? "transparent" : isPassed ? theme.olive : theme.border;
        const bottomLineColor = isPassed ? theme.olive : theme.border;

        const handlePressRow = () => {
          if (isLocked) {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            Alert.alert(
              "Les vergrendeld",
              "Rond eerst de vorige letterles af om deze stap vrij te spelen."
            );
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
                    <Text style={styles.nodeActiveNum}>{item.lesson.order}</Text>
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
                      {item.lesson.order}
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
                      ± {item.lesson.estimatedMinutes} min · {item.lesson.shortActivityNl}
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
                      ± {item.lesson.estimatedMinutes} min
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
    </View>
  );
};

const styles = StyleSheet.create({
  collapsedWrap: {
    marginBottom: 14,
  },
  collapsedCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 11,
    gap: 11,
  },
  collapsedIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  collapsedTextWrap: { flex: 1 },
  collapsedTitle: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 14 },
  collapsedSub: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 12, marginTop: 1 },
  sectionWrap: {
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 8,
    gap: 10,
  },
  headerLeft: { flex: 1 },
  partHeader: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  phaseLabel: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
    letterSpacing: 1.1,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 1,
  },
  headerLinkBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  headerLinkText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
  },
  placementPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  placementPillText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
  },
  nodeRow: { flexDirection: "row", alignItems: "stretch" },
  railCol: { width: 38, alignItems: "center", marginRight: 10 },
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
  nodeIdleNum: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 11 },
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
  nodeActiveNum: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 11, color: "#FFFFFF" },
  contentCol: { flex: 1, justifyContent: "center", paddingVertical: 3 },
  activeCardShell: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 18,
    marginVertical: 4,
    paddingVertical: 13,
    paddingHorizontal: 16,
    minHeight: 68,
    elevation: 3,
  },
  activeTextWrap: { flex: 1, paddingRight: 12 },
  activeTitle: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 16, color: "#FFFFFF" },
  activeSubtitle: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.86)",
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
});
