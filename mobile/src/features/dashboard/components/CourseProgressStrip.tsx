import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Award, BookOpen, ChevronRight } from "lucide-react-native";
import { useSuryoyeTheme } from "../../../theme/colors";
import { getDisplayPhaseNumber } from "../../../engine/learningPathMeta";
import { LearningProgressSnapshot } from "../../../engine/learningProgress";

interface CourseProgressStripProps {
  progress: LearningProgressSnapshot;
  onPress: () => void;
}

export const CourseProgressStrip: React.FC<CourseProgressStripProps> = ({ progress, onPress }) => {
  const theme = useSuryoyeTheme();

  if (progress.isScriptGateActive && progress.scriptPhase) {
    const scriptPhase = progress.scriptPhase;
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`Deel 1: Het Schrift, ${scriptPhase.completedCount} van ${scriptPhase.totalCount} lessen behaald`}
        style={({ pressed }) => [
          styles.container,
          {
            backgroundColor: theme.surfaceElevated,
            borderColor: theme.border,
            opacity: pressed ? 0.88 : 1,
          },
        ]}
      >
        <View style={styles.topRow}>
          <Text style={[styles.phaseTitle, { color: theme.textPrimary }]} numberOfLines={1}>
            Deel 1 · Het Schrift
          </Text>

          <View style={styles.rightMeta}>
            <Text style={[styles.chapterCount, { color: theme.textSecondary }]}>
              {scriptPhase.completedCount}/{scriptPhase.totalCount} lessen
            </Text>
            <ChevronRight size={14} color={theme.textMuted} />
          </View>
        </View>

        <View style={styles.segmentsRow}>
          {scriptPhase.lessons.map((item) => {
            const isCompleted = item.state === "completed";
            const isActive = item.state === "active";
            const isInProgress = item.state === "in_progress";

            return (
              <View
                key={item.lesson.id}
                style={[
                  styles.segmentTrack,
                  {
                    backgroundColor: isCompleted ? theme.olive : theme.surface,
                    borderWidth: isActive ? 1.5 : 0,
                    borderColor: isActive ? theme.primary : "transparent",
                  },
                ]}
              >
                {isInProgress && (
                  <View
                    style={[
                      styles.segmentPartialFill,
                      {
                        width: "50%",
                        backgroundColor: theme.primary,
                      },
                    ]}
                  />
                )}
              </View>
            );
          })}

          <View
            style={[
              styles.phaseNode,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
            ]}
          >
            <BookOpen size={11} color={theme.textMuted} />
          </View>
        </View>
      </Pressable>
    );
  }

  const currentPhase = progress.currentPhase;

  if (!currentPhase || progress.totalChaptersCount === 0) {
    return null;
  }

  const displayPhaseNumber = getDisplayPhaseNumber(currentPhase.phase.id);
  const phaseExamPassed = currentPhase.phaseExamPassed;
  const phaseExamReady = currentPhase.isPhaseExamReady;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Fase ${displayPhaseNumber}: ${currentPhase.phase.title}, ${currentPhase.passedChapters} van ${currentPhase.totalChapters} hoofdstukken gehaald`}
      style={({ pressed }) => [
        styles.container,
        {
          backgroundColor: theme.surfaceElevated,
          borderColor: theme.border,
          opacity: pressed ? 0.88 : 1,
        },
      ]}
    >
      <View style={styles.topRow}>
        <Text style={[styles.phaseTitle, { color: theme.textPrimary }]} numberOfLines={1}>
          Fase {displayPhaseNumber} · {currentPhase.phase.title}
        </Text>

        <View style={styles.rightMeta}>
          {progress.pendingExamsCount > 0 && (
            <View style={[styles.examBadge, { backgroundColor: theme.primarySoft }]}>
              <Text style={[styles.examBadgeText, { color: theme.primary }]}>
                {progress.pendingExamsCount === 1
                  ? "Toets klaar"
                  : `${progress.pendingExamsCount} toetsen`}
              </Text>
            </View>
          )}
          <Text style={[styles.chapterCount, { color: theme.textSecondary }]}>
            {currentPhase.passedChapters}/{currentPhase.totalChapters} hoofdstukken
          </Text>
          <ChevronRight size={14} color={theme.textMuted} />
        </View>
      </View>

      <View style={styles.segmentsRow}>
        {currentPhase.lessons.map((lesson) => {
          const isPassed = lesson.chapterState === "passed";
          const isExamPending =
            lesson.chapterState === "ready_for_exam" || lesson.chapterState === "needs_remediation";
          const isInProgress = lesson.chapterState === "in_progress";

          return (
            <View
              key={lesson.id}
              style={[
                styles.segmentTrack,
                {
                  backgroundColor: isPassed
                    ? theme.olive
                    : isExamPending
                      ? theme.primary
                      : theme.surface,
                },
              ]}
            >
              {isInProgress && (
                <View
                  style={[
                    styles.segmentPartialFill,
                    {
                      width: `${Math.max(12, lesson.progressPercent)}%`,
                      backgroundColor: theme.primary,
                    },
                  ]}
                />
              )}
            </View>
          );
        })}

        <View
          style={[
            styles.phaseNode,
            {
              backgroundColor: phaseExamPassed
                ? theme.olive
                : phaseExamReady
                  ? theme.saffron
                  : theme.surface,
              borderColor: phaseExamPassed
                ? theme.olive
                : phaseExamReady
                  ? theme.saffron
                  : theme.border,
            },
          ]}
        >
          <Award
            size={11}
            color={phaseExamPassed ? "#FFFFFF" : phaseExamReady ? "#231F1C" : theme.textMuted}
          />
        </View>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 10,
    marginBottom: 14,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
    gap: 8,
  },
  phaseTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
    flexShrink: 1,
  },
  rightMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  examBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  examBadgeText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 10,
  },
  chapterCount: {
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
  },
  segmentsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  segmentTrack: {
    flex: 1,
    height: 6,
    borderRadius: 999,
    overflow: "hidden",
  },
  segmentPartialFill: {
    height: "100%",
    borderRadius: 999,
  },
  phaseNode: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
});
