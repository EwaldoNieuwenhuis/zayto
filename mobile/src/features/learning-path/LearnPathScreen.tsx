import React, { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Award, Check, ClipboardCheck, Play } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../theme/colors";
import { padSertoText } from "../../theme/typography";
import {
  examRepository,
  ExamResultRow,
  lessonRepository,
  LessonWithProgress,
  wordRepository,
} from "../../core/db/repositories";
import { WordRow } from "../../db/schema";
import {
  getLessonRoundMeta,
  getShortLessonTitle,
  LEARNING_PHASES,
} from "../../engine/learningPathMeta";
import { cleanSertoDisplay } from "../../engine/suraytLinguistics";
import { ChapterActionModal } from "./components/ChapterActionModal";

export default function LearnPathScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const [lessons, setLessons] = useState<LessonWithProgress[]>([]);
  const [examResults, setExamResults] = useState<Record<string, ExamResultRow>>(
    {}
  );

  const [selectedChapter, setSelectedChapter] =
    useState<LessonWithProgress | null>(null);
  const [wordListMode, setWordListMode] = useState(false);
  const [chapterWords, setChapterWords] = useState<WordRow[]>([]);

  useFocusEffect(
    useCallback(() => {
      setLessons(lessonRepository.getAllWithProgress());
      setExamResults(examRepository.getAllResults());
    }, [])
  );

  const activeLesson = useMemo(() => {
    if (lessons.length === 0) return null;
    return (
      lessons.find((l) => l.chapterState !== "passed") ??
      lessons[lessons.length - 1]
    );
  }, [lessons]);

  const completedCount = useMemo(
    () => lessons.filter((l) => l.chapterState === "passed").length,
    [lessons]
  );

  const openLesson = async (lessonId: string) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push(`/lesson/${lessonId}` as any);
  };

  const openExam = async (examKey: string) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push(`/exam/${examKey}` as any);
  };

  const handleTapChapter = (lesson: LessonWithProgress) => {
    if (lesson.chapterState === "passed") {
      Haptics.selectionAsync();
      setWordListMode(false);
      setSelectedChapter(lesson);
      return;
    }
    if (lesson.chapterState === "ready_for_exam") {
      openExam(`chapter_${lesson.id}`);
      return;
    }
    openLesson(lesson.id);
  };

  const closeModal = () => {
    setSelectedChapter(null);
    setWordListMode(false);
    setChapterWords([]);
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
        <View style={styles.topHeader}>
          <Text style={[styles.screenTitle, { color: theme.textPrimary }]}>
            Leerpad
          </Text>
          <Text style={[styles.counterText, { color: theme.textMuted }]}>
            {completedCount} / {lessons.length || 16}
          </Text>
        </View>

        {LEARNING_PHASES.map((phase) => {
          const phaseLessons = lessons.filter(
            (l) =>
              l.orderIndex >= phase.minOrder && l.orderIndex <= phase.maxOrder
          );
          if (phaseLessons.length === 0) return null;

          const phaseExamKey = `phase_${phase.id}`;
          const phaseExam = examResults[phaseExamKey];
          const phasePassed = Boolean(phaseExam?.passed);
          const allChaptersPassed = phaseLessons.every(
            (l) => l.chapterState === "passed"
          );

          return (
            <View key={phase.id} style={styles.phaseSection}>
              <Text style={[styles.phaseLabel, { color: theme.textMuted }]}>
                FASE {phase.id} · {phase.title.toUpperCase()}
              </Text>

              {phaseLessons.map((lesson, idx) => {
                const isPassed = lesson.chapterState === "passed";
                const isReadyForExam = lesson.chapterState === "ready_for_exam";
                const isCurrent = activeLesson?.id === lesson.id && !isPassed;
                const isFirst = idx === 0;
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
                    <View style={styles.railCol}>
                      <View
                        style={[
                          styles.railHalf,
                          {
                            backgroundColor: isFirst
                              ? "transparent"
                              : isPassed || isCurrent || isReadyForExam
                              ? theme.olive
                              : theme.border,
                          },
                        ]}
                      />
                      {isPassed ? (
                        <View
                          style={[
                            styles.nodeSmall,
                            {
                              backgroundColor: theme.olive,
                              borderColor: theme.olive,
                            },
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
                            {isReadyForExam ? (
                              <ClipboardCheck size={13} color="#FFFFFF" />
                            ) : (
                              <Text style={styles.nodeActiveNum}>
                                {lesson.orderIndex}
                              </Text>
                            )}
                          </View>
                        </View>
                      ) : (
                        <View
                          style={[
                            styles.nodeSmall,
                            {
                              backgroundColor: theme.background,
                              borderColor: isReadyForExam
                                ? theme.primary
                                : theme.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.nodeUpcomingNum,
                              {
                                color: isReadyForExam
                                  ? theme.primary
                                  : theme.textMuted,
                              },
                            ]}
                          >
                            {lesson.orderIndex}
                          </Text>
                        </View>
                      )}
                      <View
                        style={[
                          styles.railHalf,
                          {
                            backgroundColor: isPassed ? theme.olive : theme.border,
                          },
                        ]}
                      />
                    </View>

                    <View style={styles.contentCol}>
                      {isCurrent ? (
                        <Pressable
                          onPress={() => handleTapChapter(lesson)}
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
                              {isReadyForExam
                                ? `Hoofdstuktoets · ${shortTitle}`
                                : shortTitle}
                            </Text>
                            <Text
                              style={styles.activeSubtitle}
                              numberOfLines={1}
                            >
                              {isReadyForExam ? (
                                lesson.needsRemediation ? (
                                  "Oefen eerst je fouten om opnieuw te starten"
                                ) : (
                                  "12 vragen · Bewijs je beheersing"
                                )
                              ) : (
                                <>
                                  <Text style={styles.activeSubtitleSerto}>
                                    {padSertoText(
                                      cleanSertoDisplay(lesson.titleSuraytSerto)
                                    )}
                                  </Text>
                                  {` · ${lesson.titleSuraytLat}`}
                                </>
                              )}
                            </Text>

                            {!isReadyForExam && roundMeta.completedRounds > 0 && (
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
                                  {roundMeta.completedRounds}/
                                  {roundMeta.totalRounds}
                                </Text>
                              </View>
                            )}
                          </View>

                          <View style={styles.playCircle}>
                            {isReadyForExam ? (
                              <ClipboardCheck size={19} color={theme.primary} />
                            ) : (
                              <Play
                                size={18}
                                color={theme.primary}
                                fill={theme.primary}
                              />
                            )}
                          </View>
                        </Pressable>
                      ) : (
                        <Pressable
                          onPress={() => handleTapChapter(lesson)}
                          style={({ pressed }) => [
                            styles.plainRow,
                            { opacity: pressed ? 0.65 : 1 },
                          ]}
                        >
                          <Text
                            style={[
                              styles.plainTitle,
                              {
                                color: isPassed
                                  ? theme.textSecondary
                                  : theme.textPrimary,
                              },
                            ]}
                            numberOfLines={1}
                          >
                            {shortTitle}
                          </Text>

                          {isPassed && lesson.bestExamScore !== null && (
                            <Text style={[styles.tag, { color: theme.olive }]}>
                              {lesson.bestExamScore}%
                            </Text>
                          )}
                          {isReadyForExam && (
                            <Text style={[styles.tag, { color: theme.primary }]}>
                              Toets
                            </Text>
                          )}
                          {!isPassed &&
                            !isReadyForExam &&
                            lesson.learnedWords > 0 && (
                              <Text
                                style={[styles.tag, { color: theme.primary }]}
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

              <View style={styles.stopRow}>
                <View style={styles.railCol}>
                  <View
                    style={[
                      styles.railHalf,
                      {
                        backgroundColor: allChaptersPassed
                          ? theme.olive
                          : theme.border,
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.nodeSmall,
                      {
                        backgroundColor: phasePassed
                          ? theme.olive
                          : allChaptersPassed
                          ? theme.saffron
                          : theme.background,
                        borderColor: phasePassed
                          ? theme.olive
                          : allChaptersPassed
                          ? theme.saffron
                          : theme.border,
                      },
                    ]}
                  >
                    <Award
                      size={13}
                      color={
                        phasePassed || allChaptersPassed
                          ? "#FFFFFF"
                          : theme.textMuted
                      }
                    />
                  </View>
                  <View
                    style={[styles.railHalf, { backgroundColor: "transparent" }]}
                  />
                </View>

                <View style={styles.contentCol}>
                  <Pressable
                    onPress={() => openExam(phaseExamKey)}
                    style={({ pressed }) => [
                      styles.phaseExamRow,
                      { opacity: pressed ? 0.65 : 1 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.phaseExamTitle,
                        {
                          color: phasePassed
                            ? theme.olive
                            : allChaptersPassed
                            ? theme.textPrimary
                            : theme.textMuted,
                        },
                      ]}
                    >
                      Fasetoets {phase.id} · {phase.title}
                    </Text>

                    {phasePassed ? (
                      <Text style={[styles.tag, { color: theme.olive }]}>
                        {phaseExam?.bestScore ?? 100}%
                      </Text>
                    ) : allChaptersPassed ? (
                      <Text style={[styles.tag, { color: theme.primary }]}>
                        Start
                      </Text>
                    ) : (
                      <Text
                        style={[styles.phaseMetaTag, { color: theme.textMuted }]}
                      >
                        20 vragen
                      </Text>
                    )}
                  </Pressable>
                </View>
              </View>
            </View>
          );
        })}
      </ScrollView>

      <ChapterActionModal
        chapter={selectedChapter}
        wordListMode={wordListMode}
        chapterWords={chapterWords}
        onClose={closeModal}
        onRefresh={(id) => {
          closeModal();
          router.push(`/lesson/${id}?mode=refresh` as any);
        }}
        onRetakeExam={(id) => {
          closeModal();
          openExam(`chapter_${id}`);
        }}
        onOpenWordList={() => {
          if (!selectedChapter) return;
          Haptics.selectionAsync();
          setChapterWords(wordRepository.getForLesson(selectedChapter.id));
          setWordListMode(true);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  scrollContent: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 32,
  },
  topHeader: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  screenTitle: { fontFamily: "NotoSans-Bold", fontSize: 24 },
  counterText: { fontFamily: "NotoSans-Bold", fontSize: 13 },
  phaseSection: { marginBottom: 20 },
  phaseLabel: {
    fontFamily: "NotoSans-Bold",
    fontSize: 11,
    letterSpacing: 1.2,
    marginBottom: 8,
    paddingLeft: 4,
  },
  stopRow: { flexDirection: "row", alignItems: "stretch" },
  railCol: { width: 34, alignItems: "center", marginRight: 12 },
  railHalf: { width: 2, flex: 1 },
  nodeSmall: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  nodeUpcomingNum: { fontFamily: "NotoSans-Bold", fontSize: 11 },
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
  nodeActiveNum: { fontFamily: "NotoSans-Bold", fontSize: 11, color: "#FFFFFF" },
  contentCol: { flex: 1, justifyContent: "center", paddingVertical: 5 },
  activeBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginVertical: 4,
    elevation: 3,
  },
  activeTextWrap: { flex: 1, paddingRight: 12 },
  activeTitle: { fontFamily: "NotoSans-Bold", fontSize: 17, color: "#FFFFFF" },
  activeSubtitle: {
    fontFamily: "NotoSans-Regular",
    fontSize: 13,
    color: "rgba(255, 255, 255, 0.85)",
    marginTop: 2,
  },
  activeSubtitleSerto: {
    fontFamily: "NotoSansSyriacWestern-Regular",
    fontSize: 18,
    color: "rgba(255, 255, 255, 0.95)",
    writingDirection: "rtl",
  },
  activeProgressRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 },
  activeProgressTrack: {
    flex: 1,
    height: 4,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.28)",
    overflow: "hidden",
  },
  activeProgressFill: { height: "100%", borderRadius: 999, backgroundColor: "#FFFFFF" },
  activeRoundMeta: { fontFamily: "NotoSans-Bold", fontSize: 11, color: "rgba(255, 255, 255, 0.9)" },
  playCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  plainRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingRight: 6,
  },
  plainTitle: { fontFamily: "NotoSans-Bold", fontSize: 15, flex: 1 },
  tag: { fontFamily: "NotoSans-Bold", fontSize: 12, marginLeft: 8 },
  phaseExamRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 11,
    paddingRight: 6,
  },
  phaseExamTitle: { fontFamily: "NotoSans-Bold", fontSize: 14, flex: 1 },
  phaseMetaTag: { fontFamily: "NotoSans-Regular", fontSize: 12, marginLeft: 8 },
});
