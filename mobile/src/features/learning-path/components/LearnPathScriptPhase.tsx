import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { BookOpen, Check, ChevronDown, ChevronRight, ChevronUp, Play } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../../theme/colors";
import { padSertoText, SURAYT_FONTS } from "../../../theme/typography";
import { ScriptLessonId, ScriptPhaseSummary } from "../../alphabet/engine/scriptCurriculum";

interface LearnPathScriptPhaseProps {
  summary: ScriptPhaseSummary;
  onOpenScriptLesson: (lessonId: ScriptLessonId) => void;
  onOpenAlphabetHub: () => void;
  onToggleSkipped: (skipped: boolean) => void;
}

/**
 * Guided Western Syriac (Serto) script section placed directly above Part 1 on the Learning Path.
 * Collapses into a compact summary strip once completed or skipped so Part 1 stays above the fold.
 */
export const LearnPathScriptPhase: React.FC<LearnPathScriptPhaseProps> = ({
  summary,
  onOpenScriptLesson,
  onOpenAlphabetHub,
  onToggleSkipped,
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
            {summary.isCompleted ? (
              <Check size={14} color="#FFFFFF" strokeWidth={3} />
            ) : (
              <BookOpen size={14} color={theme.primary} />
            )}
          </View>
          <View style={styles.collapsedTextWrap}>
            <Text style={[styles.collapsedTitle, { color: theme.textPrimary }]}>
              Het Schrift · Olafbeṯ
            </Text>
            <Text style={[styles.collapsedSub, { color: theme.textSecondary }]}>
              {summary.isCompleted
                ? `${summary.completedCount}/${summary.totalCount} schriftlessen behaald`
                : `Overgeslagen · ${summary.completedCount}/${summary.totalCount} behaald`}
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
          <Text style={[styles.sectionKicker, { color: theme.primary }]}>
            HET SCHRIFT · OLAFBEṮ
          </Text>
          <Text style={[styles.sectionSub, { color: theme.textSecondary }]}>
            Leer eerst de letters en klinkers lezen ({summary.completedCount}/{summary.totalCount})
          </Text>
        </View>

        <View style={styles.headerActions}>
          {summary.isSkipped && !summary.isCompleted && (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                onToggleSkipped(false);
              }}
              hitSlop={8}
              style={styles.headerLinkBtn}
            >
              <Text style={[styles.headerLinkText, { color: theme.primary }]}>Hervatten</Text>
            </Pressable>
          )}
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
                onToggleSkipped(true);
              }}
              hitSlop={8}
              style={styles.headerLinkBtn}
            >
              <Text style={[styles.headerLinkText, { color: theme.textMuted }]}>Overslaan</Text>
            </Pressable>
          )}
        </View>
      </View>

      {summary.lessons.map((item, idx) => {
        const isFirst = idx === 0;
        const isLast = idx === summary.lessons.length - 1;
        const isPassed = item.state === "completed";
        const isActive = item.state === "active";

        const topLineColor = isFirst ? "transparent" : isPassed ? theme.olive : theme.border;
        const bottomLineColor = isLast ? "transparent" : isPassed ? theme.olive : theme.border;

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
                    { backgroundColor: theme.background, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.nodeIdleNum, { color: theme.textMuted }]}>
                    {item.lesson.order}
                  </Text>
                </View>
              )}
              <View style={[styles.railHalf, { backgroundColor: bottomLineColor }]} />
            </View>

            <View style={styles.contentCol}>
              {isActive ? (
                <View style={[styles.activeCardShell, { backgroundColor: theme.primary }]}>
                  <Pressable
                    onPress={() => onOpenScriptLesson(item.lesson.id)}
                    style={({ pressed }) => [
                      styles.activeBarInner,
                      { opacity: pressed ? 0.92 : 1 },
                    ]}
                  >
                    <View style={styles.activeTextWrap}>
                      <Text style={styles.activeTitle} numberOfLines={1}>
                        {item.lesson.titleNl}
                      </Text>
                      <Text style={styles.activeSubtitle} numberOfLines={1}>
                        {item.lesson.subtitleNl}
                      </Text>
                      <Text style={styles.activeSertoPreview} numberOfLines={1}>
                        {padSertoText(item.lesson.sertoPreview)}
                      </Text>
                    </View>
                    <View style={styles.playCircle}>
                      <Play size={18} color={theme.primary} fill={theme.primary} />
                    </View>
                  </Pressable>

                  <Pressable
                    onPress={onOpenAlphabetHub}
                    style={({ pressed }) => [
                      styles.activeCardFooter,
                      { opacity: pressed ? 0.8 : 1 },
                    ]}
                  >
                    <BookOpen size={14} color="rgba(255, 255, 255, 0.92)" />
                    <Text style={styles.activeCardFooterText} numberOfLines={1}>
                      Volledige alfabetkaart & klinkers bekijken
                    </Text>
                    <ChevronRight size={14} color="rgba(255, 255, 255, 0.82)" />
                  </Pressable>
                </View>
              ) : (
                <Pressable
                  onPress={() => onOpenScriptLesson(item.lesson.id)}
                  style={({ pressed }) => [styles.plainRow, { opacity: pressed ? 0.65 : 1 }]}
                >
                  <View style={styles.plainTextWrap}>
                    <Text
                      style={[
                        styles.plainTitle,
                        { color: isPassed ? theme.textPrimary : theme.textSecondary },
                      ]}
                      numberOfLines={1}
                    >
                      {item.lesson.titleNl}
                    </Text>
                    <Text style={[styles.plainSub, { color: theme.textMuted }]} numberOfLines={1}>
                      {item.lesson.subtitleNl}
                    </Text>
                  </View>

                  {isPassed ? (
                    <Text style={[styles.tag, { color: theme.olive }]}>
                      {item.bestScore ?? 100}%
                    </Text>
                  ) : item.bestScore !== null ? (
                    <Text style={[styles.tag, { color: theme.primary }]}>{item.bestScore}%</Text>
                  ) : (
                    <ChevronRight size={16} color={theme.textMuted} />
                  )}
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
    marginBottom: 18,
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
    marginBottom: 22,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 8,
    gap: 10,
  },
  headerLeft: { flex: 1 },
  sectionKicker: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
    letterSpacing: 1.2,
  },
  sectionSub: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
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
  contentCol: { flex: 1, justifyContent: "center", paddingVertical: 4 },
  activeCardShell: {
    borderRadius: 18,
    marginVertical: 4,
    elevation: 3,
    overflow: "hidden",
  },
  activeBarInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  activeTextWrap: { flex: 1, paddingRight: 12 },
  activeTitle: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 16, color: "#FFFFFF" },
  activeSubtitle: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.85)",
    marginTop: 2,
  },
  activeSertoPreview: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 20,
    lineHeight: 32,
    color: "rgba(255, 255, 255, 0.96)",
    paddingHorizontal: 4,
    includeFontPadding: true,
    writingDirection: "rtl",
    textAlign: "left",
    marginTop: 4,
  },
  playCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  activeCardFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255, 255, 255, 0.25)",
    backgroundColor: "rgba(0, 0, 0, 0.12)",
  },
  activeCardFooterText: {
    flex: 1,
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.94)",
  },
  plainRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    paddingRight: 6,
    gap: 8,
  },
  plainTextWrap: { flex: 1 },
  plainTitle: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 14 },
  plainSub: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 11, marginTop: 1 },
  tag: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 12, marginLeft: 8 },
});
