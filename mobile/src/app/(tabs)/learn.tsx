import React, { useCallback, useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Check, Play } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../theme/colors";
import {
  getAllLessonsWithProgress,
  LessonWithProgress,
} from "../../db/queries/lessons";
import {
  getLessonRoundMeta,
  getShortLessonTitle,
  LEARNING_PHASES,
} from "../../engine/learningPathMeta";

export default function LearnPathScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const [lessons, setLessons] = useState<LessonWithProgress[]>([]);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      getAllLessonsWithProgress().then((rows) => {
        if (mounted) setLessons(rows);
      });
      return () => {
        mounted = false;
      };
    }, [])
  );

  const activeLesson = useMemo(() => {
    if (lessons.length === 0) return null;
    return (
      lessons.find((l) => l.progressPercent < 100) ?? lessons[lessons.length - 1]
    );
  }, [lessons]);

  const completedCount = useMemo(
    () => lessons.filter((l) => l.progressPercent >= 100 && l.totalWords > 0).length,
    [lessons]
  );

  const openLesson = async (lessonId: string) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push(`/lesson/${lessonId}` as any);
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.background }]}
      edges={["top"]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Ultra-compacte topregel */}
        <View style={styles.topHeader}>
          <Text style={[styles.screenTitle, { color: theme.textPrimary }]}>
            Leerpad
          </Text>
          <Text style={[styles.counterText, { color: theme.textMuted }]}>
            {completedCount} / {lessons.length || 16}
          </Text>
        </View>

        {/* 2. 4 Rustige Fasen */}
        {LEARNING_PHASES.map((phase) => {
          const phaseLessons = lessons.filter(
            (l) => l.orderIndex >= phase.minOrder && l.orderIndex <= phase.maxOrder
          );
          if (phaseLessons.length === 0) return null;

          return (
            <View key={phase.id} style={styles.phaseSection}>
              <Text style={[styles.phaseLabel, { color: theme.textMuted }]}>
                FASE {phase.id} · {phase.title.toUpperCase()}
              </Text>

              {phaseLessons.map((lesson, idx) => {
                const isCompleted =
                  lesson.progressPercent >= 100 && lesson.totalWords > 0;
                const isCurrent = activeLesson?.id === lesson.id && !isCompleted;
                const isFirst = idx === 0;
                const isLast = idx === phaseLessons.length - 1;
                const shortTitle = getShortLessonTitle(
                  lesson.orderIndex,
                  lesson.titleNl
                );
                const roundMeta = getLessonRoundMeta(
                  lesson.learnedWords,
                  lesson.totalWords,
                  4
                );

                return (
                  <View key={lesson.id} style={styles.stopRow}>
                    {/* Linker pad: verticaal gecentreerd knooppunt */}
                    <View style={styles.railCol}>
                      <View
                        style={[
                          styles.railHalf,
                          {
                            backgroundColor: isFirst
                              ? "transparent"
                              : isCompleted || isCurrent
                              ? theme.olive
                              : theme.border,
                          },
                        ]}
                      />

                      {isCompleted ? (
                        <View
                          style={[
                            styles.nodeSmall,
                            { backgroundColor: theme.olive, borderColor: theme.olive },
                          ]}
                        >
                          <Check size={13} color="#FFFFFF" strokeWidth={3} />
                        </View>
                      ) : isCurrent ? (
                        <View
                          style={[
                            styles.nodeActiveRing,
                            { backgroundColor: theme.primarySoft },
                          ]}
                        >
                          <View
                            style={[
                              styles.nodeActiveDot,
                              { backgroundColor: theme.primary },
                            ]}
                          >
                            <Text style={styles.nodeActiveNum}>
                              {lesson.orderIndex}
                            </Text>
                          </View>
                        </View>
                      ) : (
                        <View
                          style={[
                            styles.nodeSmall,
                            {
                              backgroundColor: theme.background,
                              borderColor: theme.border,
                            },
                          ]}
                        >
                          <Text
                            style={[styles.nodeUpcomingNum, { color: theme.textMuted }]}
                          >
                            {lesson.orderIndex}
                          </Text>
                        </View>
                      )}

                      <View
                        style={[
                          styles.railHalf,
                          {
                            backgroundColor: isLast
                              ? "transparent"
                              : isCompleted
                              ? theme.olive
                              : theme.border,
                          },
                        ]}
                      />
                    </View>

                    {/* Rechter inhoud */}
                    <View style={styles.contentCol}>
                      {isCurrent ? (
                        /* Slanke horizontale rode focus-balk */
                        <Pressable
                          onPress={() => openLesson(lesson.id)}
                          style={({ pressed }) => [
                            styles.activeBar,
                            {
                              backgroundColor: theme.primary,
                              opacity: pressed ? 0.93 : 1,
                              transform: [{ scale: pressed ? 0.985 : 1 }],
                            },
                          ]}
                        >
                          <View style={styles.activeTextWrap}>
                            <Text style={styles.activeTitle} numberOfLines={1}>
                              {shortTitle}
                            </Text>
                            <Text style={styles.activeSubtitle} numberOfLines={1}>
                              {lesson.titleSuraytSerto} · {lesson.titleSuraytLat}
                            </Text>

                            {/* Alleen voortgang tonen als er > 0 rondes af zijn */}
                            {roundMeta.completedRounds > 0 && (
                              <View style={styles.activeProgressRow}>
                                <View style={styles.activeProgressTrack}>
                                  <View
                                    style={[
                                      styles.activeProgressFill,
                                      { width: `${lesson.progressPercent}%` },
                                    ]}
                                  />
                                </View>
                                <Text style={styles.activeRoundMeta}>
                                  {roundMeta.completedRounds}/{roundMeta.totalRounds}
                                </Text>
                              </View>
                            )}
                          </View>

                          <View style={styles.playCircle}>
                            <Play
                              size={18}
                              color={theme.primary}
                              fill={theme.primary}
                            />
                          </View>
                        </Pressable>
                      ) : (
                        /* Borderless voltooide & toekomstige halte */
                        <Pressable
                          onPress={() => openLesson(lesson.id)}
                          style={({ pressed }) => [
                            styles.plainRow,
                            { opacity: pressed ? 0.65 : 1 },
                          ]}
                        >
                          <Text
                            style={[
                              styles.plainTitle,
                              {
                                color: isCompleted
                                  ? theme.textSecondary
                                  : theme.textPrimary,
                              },
                            ]}
                            numberOfLines={1}
                          >
                            {shortTitle}
                          </Text>

                          {!isCompleted && lesson.learnedWords > 0 && (
                            <Text
                              style={[styles.inProgressTag, { color: theme.primary }]}
                            >
                              {lesson.progressPercent}%
                            </Text>
                          )}
                        </Pressable>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          );
        })}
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
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 32,
  },

  /* 1. Ultra-compacte topregel */
  topHeader: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  screenTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 24,
  },
  counterText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 13,
  },

  /* 2. Fasen */
  phaseSection: {
    marginBottom: 20,
  },
  phaseLabel: {
    fontFamily: "NotoSans-Bold",
    fontSize: 11,
    letterSpacing: 1.2,
    marginBottom: 8,
    paddingLeft: 4,
  },

  /* 3. Routepaden met verticaal gecentreerde knooppunten */
  stopRow: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  railCol: {
    width: 34,
    alignItems: "center",
    marginRight: 12,
  },
  railHalf: {
    width: 2,
    flex: 1,
  },
  nodeSmall: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  nodeUpcomingNum: {
    fontFamily: "NotoSans-Bold",
    fontSize: 11,
  },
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
  nodeActiveNum: {
    fontFamily: "NotoSans-Bold",
    fontSize: 11,
    color: "#FFFFFF",
  },
  contentCol: {
    flex: 1,
    justifyContent: "center",
    paddingVertical: 5,
  },

  /* Slanke horizontale rode focus-balk */
  activeBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginVertical: 4,
    elevation: 3,
    shadowColor: "#8C1D24",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  activeTextWrap: {
    flex: 1,
    paddingRight: 12,
  },
  activeTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 17,
    color: "#FFFFFF",
  },
  activeSubtitle: {
    fontFamily: "NotoSans-Regular",
    fontSize: 13,
    color: "rgba(255, 255, 255, 0.82)",
    marginTop: 2,
  },
  activeProgressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 8,
  },
  activeProgressTrack: {
    flex: 1,
    height: 4,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.28)",
    overflow: "hidden",
  },
  activeProgressFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
  },
  activeRoundMeta: {
    fontFamily: "NotoSans-Bold",
    fontSize: 11,
    color: "rgba(255, 255, 255, 0.9)",
  },
  playCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    paddingLeft: 2,
  },

  /* Borderless voltooide & toekomstige halte */
  plainRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingRight: 6,
  },
  plainTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 15,
    flex: 1,
  },
  inProgressTag: {
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
    marginLeft: 8,
  },
});
