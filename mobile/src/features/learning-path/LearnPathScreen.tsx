import React, { useCallback, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import {
  Award,
  BookText,
  Check,
  ChevronRight,
  ClipboardCheck,
  Lock,
  Play,
} from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../theme/colors";
import { padSertoText } from "../../theme/typography";
import {
  examRepository,
  lessonRepository,
  LessonWithProgress,
  studyContentRepository,
  wordRepository,
} from "../../core/db/repositories";
import { WordRow } from "../../db/schema";
import { getLessonRoundMeta, getShortLessonTitle } from "../../engine/learningPathMeta";
import { LearningProgressSnapshot, resolveLearningProgress } from "../../engine/learningProgress";
import { cleanSertoDisplay } from "../../engine/suraytLinguistics";
import { ChapterActionModal } from "./components/ChapterActionModal";

function readLearnPathSnapshot(): LearningProgressSnapshot {
  const lessons = lessonRepository.getAllWithProgress();
  const examResults = examRepository.getAllResults();
  const activeSessions = examRepository.getActiveSessionSummaries();
  return resolveLearningProgress(lessons, examResults, activeSessions);
}

export default function LearnPathScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const [progress, setProgress] = useState<LearningProgressSnapshot>(() => readLearnPathSnapshot());

  const [selectedChapter, setSelectedChapter] = useState<LessonWithProgress | null>(null);
  const [wordListMode, setWordListMode] = useState(false);
  const [chapterWords, setChapterWords] = useState<WordRow[]>([]);

  const lessonIdsWithNotes = useMemo(() => {
    const ids = new Set<string>();
    for (const g of studyContentRepository.getAllGrammarSections()) {
      if (g.lessonId) ids.add(g.lessonId);
    }
    for (const c of studyContentRepository.getAllCultureNotes()) {
      if (c.lessonId) ids.add(c.lessonId);
    }
    return ids;
  }, []);

  useFocusEffect(
    useCallback(() => {
      setProgress(readLearnPathSnapshot());
    }, [])
  );

  const openLesson = async (lessonId: string, query?: string) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const suffix = query ? `?${query}` : "";
    router.push(`/lesson/${lessonId}${suffix}` as any);
  };

  const openExam = async (examKey: string) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push(`/exam/${examKey}` as any);
  };

  const handleTapChapter = (lesson: LessonWithProgress) => {
    const lockInfo = progress.chapterLocks[lesson.id];
    if (lockInfo?.isLocked) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      Alert.alert(
        "Hoofdstuk vergrendeld",
        lockInfo.messageNl ?? "Rond eerst je vorige stap af om dit hoofdstuk vrij te spelen."
      );
      return;
    }
    if (lesson.chapterState === "passed") {
      Haptics.selectionAsync();
      setWordListMode(false);
      setSelectedChapter(lesson);
      return;
    }
    if (lesson.chapterState === "needs_remediation") {
      openLesson(
        lesson.id,
        `mode=remediation&examKey=${encodeURIComponent(`chapter_${lesson.id}`)}`
      );
      return;
    }
    if (lesson.chapterState === "ready_for_exam") {
      openExam(`chapter_${lesson.id}`);
      return;
    }
    openLesson(lesson.id);
  };

  const handleTapPhaseExam = (
    phaseExamKey: string,
    isPhaseExamUnlocked: boolean,
    lockMessageNl: string | null,
    needsRemediation: boolean,
    lastPhaseLessonId: string
  ) => {
    if (!isPhaseExamUnlocked) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      Alert.alert(
        "Fasetoets vergrendeld",
        lockMessageNl ?? "Haal eerst alle hoofdstukken van deze fase."
      );
      return;
    }
    if (needsRemediation && lastPhaseLessonId) {
      openLesson(lastPhaseLessonId, `mode=remediation&examKey=${encodeURIComponent(phaseExamKey)}`);
      return;
    }
    openExam(phaseExamKey);
  };

  const closeModal = () => {
    setSelectedChapter(null);
    setWordListMode(false);
    setChapterWords([]);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.topHeader}>
          <Text style={[styles.screenTitle, { color: theme.textPrimary }]}>Leerpad</Text>
          <Text style={[styles.counterText, { color: theme.textMuted }]}>
            {progress.passedChaptersCount} / {progress.totalChaptersCount || 24}
          </Text>
        </View>

        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            router.push("/alphabet" as any);
          }}
          style={({ pressed }) => [
            styles.alphabetBanner,
            {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.border,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <View style={[styles.alphabetGlyphBox, { backgroundColor: theme.primarySoft }]}>
            <Text style={[styles.alphabetGlyph, { color: theme.primary }]}>
              {padSertoText("ܐܒ")}
            </Text>
          </View>
          <View style={styles.alphabetMeta}>
            <Text style={[styles.alphabetTitle, { color: theme.textPrimary }]}>
              Alfabet & Zow&apos;e (Olafbeṯ)
            </Text>
            <Text style={[styles.alphabetSub, { color: theme.textSecondary }]}>
              31 letters · 20 klinkers · vormen, audio & oefenen
            </Text>
          </View>
          <ChevronRight size={20} color={theme.textMuted} />
        </Pressable>

        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            router.push("/reading" as any);
          }}
          style={({ pressed }) => [
            styles.alphabetBanner,
            {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.border,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <View style={[styles.alphabetGlyphBox, { backgroundColor: theme.oliveSoft }]}>
            <BookText size={22} color={theme.olive} />
          </View>
          <View style={styles.alphabetMeta}>
            <Text style={[styles.alphabetTitle, { color: theme.textPrimary }]}>
              Bibliotheek (Qëryono & Surcofo)
            </Text>
            <Text style={[styles.alphabetSub, { color: theme.textSecondary }]}>
              10 verhalen met audio · werkwoord- & grammaticagids
            </Text>
          </View>
          <ChevronRight size={20} color={theme.textMuted} />
        </Pressable>

        {progress.phases.map((phaseSummary) => {
          const {
            phase,
            lessons: phaseLessons,
            phaseExamKey,
            phaseExamPassed: phasePassed,
            phaseExamNeedsRemediation,
            phaseExamBestScore,
            allChaptersPassed,
            isPhaseUnlocked,
            isPhaseExamUnlocked,
            phaseExamLockMessageNl,
          } = phaseSummary;
          const isPhaseExamActive = progress.activePhaseExamKey === phaseExamKey;
          const lastPhaseLessonId = phaseLessons[phaseLessons.length - 1]?.id ?? "";

          return (
            <View key={phase.id} style={styles.phaseSection}>
              {phase.id === 1 && (
                <Text style={[styles.partHeader, { color: theme.primary }]}>
                  DEEL 1 · BASISCURSUS (A1–A2)
                </Text>
              )}
              {phase.id === 5 && (
                <Text style={[styles.partHeader, { color: theme.primary }]}>
                  DEEL 2 · VERDIEPING (B1–B2)
                </Text>
              )}
              <Text style={[styles.phaseLabel, { color: theme.textMuted }]}>
                FASE {phase.id} · {phase.title.toUpperCase()}
                {!isPhaseUnlocked ? " · VERGRENDELD" : ""}
              </Text>

              {phaseLessons.map((lesson, idx) => {
                const lockInfo = progress.chapterLocks[lesson.id];
                const isLocked = Boolean(lockInfo?.isLocked);
                const isPassed = lesson.chapterState === "passed";
                const isNeedsRemediation = lesson.chapterState === "needs_remediation";
                const isReadyForExam =
                  lesson.chapterState === "ready_for_exam" || isNeedsRemediation;
                const isCurrent = progress.activeLessonId === lesson.id && !isPassed;
                const isFirst = idx === 0;
                const shortTitle = getShortLessonTitle(lesson.orderIndex, lesson.titleNl);
                const roundMeta = getLessonRoundMeta(lesson.learnedWords, lesson.totalWords, 4);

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
                            {
                              backgroundColor: isNeedsRemediation
                                ? theme.terracottaSoft
                                : theme.primarySoft,
                            },
                          ]}
                        >
                          <View
                            style={[
                              styles.nodeActiveDot,
                              {
                                backgroundColor: isNeedsRemediation
                                  ? theme.terracotta
                                  : theme.primary,
                              },
                            ]}
                          >
                            {isNeedsRemediation ? (
                              <Lock size={12} color="#FFFFFF" />
                            ) : isReadyForExam ? (
                              <ClipboardCheck size={13} color="#FFFFFF" />
                            ) : (
                              <Text style={styles.nodeActiveNum}>{lesson.orderIndex}</Text>
                            )}
                          </View>
                        </View>
                      ) : (
                        <View
                          style={[
                            styles.nodeSmall,
                            {
                              backgroundColor: isLocked ? theme.surface : theme.background,
                              borderColor: isLocked
                                ? theme.border
                                : isNeedsRemediation
                                  ? theme.terracotta
                                  : isReadyForExam
                                    ? theme.primary
                                    : theme.border,
                            },
                          ]}
                        >
                          {isLocked ? (
                            <Lock size={11} color={theme.textMuted} />
                          ) : (
                            <Text
                              style={[
                                styles.nodeUpcomingNum,
                                {
                                  color: isNeedsRemediation
                                    ? theme.terracotta
                                    : isReadyForExam
                                      ? theme.primary
                                      : theme.textMuted,
                                },
                              ]}
                            >
                              {lesson.orderIndex}
                            </Text>
                          )}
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
                        <View>
                          <Pressable
                            onPress={() => handleTapChapter(lesson)}
                            style={({ pressed }) => [
                              styles.activeBar,
                              {
                                backgroundColor: isNeedsRemediation
                                  ? theme.terracotta
                                  : theme.primary,
                                opacity: pressed ? 0.93 : 1,
                                transform: [{ scale: pressed ? 0.985 : 1 }],
                              },
                            ]}
                          >
                            <View style={styles.activeTextWrap}>
                              <Text style={styles.activeTitle} numberOfLines={1}>
                                {isNeedsRemediation
                                  ? `Fouten oefenen · ${shortTitle}`
                                  : isReadyForExam
                                    ? `Hoofdstuktoets · ${shortTitle}`
                                    : shortTitle}
                              </Text>
                              <Text style={styles.activeSubtitle} numberOfLines={1}>
                                {isNeedsRemediation ? (
                                  "5 fouten oefenen voor herkansing"
                                ) : isReadyForExam ? (
                                  "12 vragen · Bewijs je beheersing"
                                ) : (
                                  <>
                                    <Text style={styles.activeSubtitleSerto}>
                                      {padSertoText(cleanSertoDisplay(lesson.titleSuraytSerto))}
                                    </Text>
                                    {` · ${lesson.titleSuraytLat}`}
                                  </>
                                )}
                              </Text>

                              {!isReadyForExam && lesson.learnedWords > 0 && (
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
                                    Ronde {roundMeta.currentRound}/{roundMeta.totalRounds} ·{" "}
                                    {lesson.learnedWords}/{lesson.totalWords}
                                  </Text>
                                </View>
                              )}
                            </View>

                            <View style={styles.playCircle}>
                              {isNeedsRemediation ? (
                                <Lock size={18} color={theme.terracotta} />
                              ) : isReadyForExam ? (
                                <ClipboardCheck size={19} color={theme.primary} />
                              ) : (
                                <Play size={18} color={theme.primary} fill={theme.primary} />
                              )}
                            </View>
                          </Pressable>
                          {lessonIdsWithNotes.has(lesson.id) && (
                            <Pressable
                              onPress={() => {
                                Haptics.selectionAsync();
                                router.push(`/chapter-notes/${lesson.id}` as any);
                              }}
                              style={({ pressed }) => [
                                styles.activeNotesChip,
                                {
                                  backgroundColor: theme.surfaceElevated,
                                  borderColor: theme.border,
                                  opacity: pressed ? 0.78 : 1,
                                },
                              ]}
                            >
                              <BookText size={13} color={theme.terracotta} />
                              <Text
                                style={[styles.activeNotesText, { color: theme.textSecondary }]}
                              >
                                Grammatica & Cultuur bekijken
                              </Text>
                            </Pressable>
                          )}
                        </View>
                      ) : (
                        <Pressable
                          onPress={() => handleTapChapter(lesson)}
                          style={({ pressed }) => [
                            styles.plainRow,
                            { opacity: pressed ? 0.65 : isLocked ? 0.65 : 1 },
                          ]}
                        >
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
                            {shortTitle}
                          </Text>

                          {isPassed && lesson.bestExamScore !== null && (
                            <Text style={[styles.tag, { color: theme.olive }]}>
                              {lesson.bestExamScore}%
                            </Text>
                          )}
                          {isNeedsRemediation && (
                            <Text style={[styles.tag, { color: theme.terracotta }]}>Fouten</Text>
                          )}
                          {!isNeedsRemediation && isReadyForExam && (
                            <Text style={[styles.tag, { color: theme.primary }]}>Toets</Text>
                          )}
                          {!isPassed && !isReadyForExam && lesson.learnedWords > 0 && (
                            <Text style={[styles.tag, { color: theme.primary }]}>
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
                        backgroundColor: allChaptersPassed ? theme.olive : theme.border,
                      },
                    ]}
                  />
                  {isPhaseExamActive ? (
                    <View style={[styles.nodeActiveRing, { backgroundColor: theme.goldSoft }]}>
                      <View style={[styles.nodeActiveDot, { backgroundColor: theme.saffron }]}>
                        <Award size={13} color="#231F1C" />
                      </View>
                    </View>
                  ) : (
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
                          phasePassed ? "#FFFFFF" : allChaptersPassed ? "#231F1C" : theme.textMuted
                        }
                      />
                    </View>
                  )}
                  <View style={[styles.railHalf, { backgroundColor: "transparent" }]} />
                </View>

                <View style={styles.contentCol}>
                  {isPhaseExamActive ? (
                    <Pressable
                      onPress={() =>
                        handleTapPhaseExam(
                          phaseExamKey,
                          isPhaseExamUnlocked,
                          phaseExamLockMessageNl,
                          phaseExamNeedsRemediation,
                          lastPhaseLessonId
                        )
                      }
                      style={({ pressed }) => [
                        styles.activeBar,
                        {
                          backgroundColor: theme.saffron,
                          opacity: pressed ? 0.93 : 1,
                          transform: [{ scale: pressed ? 0.985 : 1 }],
                        },
                      ]}
                    >
                      <View style={styles.activeTextWrap}>
                        <Text style={[styles.activeTitle, { color: "#231F1C" }]} numberOfLines={1}>
                          Fasetoets {phase.id} · {phase.title}
                        </Text>
                        <Text
                          style={[styles.activeSubtitle, { color: "rgba(35, 31, 28, 0.8)" }]}
                          numberOfLines={1}
                        >
                          {phaseExamNeedsRemediation
                            ? "5 fouten oefenen voor herkansing"
                            : "20 vragen · Rond deze fase af"}
                        </Text>
                      </View>

                      <View style={[styles.playCircle, { backgroundColor: "#231F1C" }]}>
                        {phaseExamNeedsRemediation ? (
                          <Lock size={17} color="#FAF6F0" />
                        ) : (
                          <Award size={19} color="#FAF6F0" />
                        )}
                      </View>
                    </Pressable>
                  ) : (
                    <Pressable
                      onPress={() =>
                        handleTapPhaseExam(
                          phaseExamKey,
                          isPhaseExamUnlocked,
                          phaseExamLockMessageNl,
                          phaseExamNeedsRemediation,
                          lastPhaseLessonId
                        )
                      }
                      style={({ pressed }) => [
                        styles.phaseExamRow,
                        { opacity: pressed ? 0.65 : isPhaseExamUnlocked ? 1 : 0.65 },
                      ]}
                    >
                      <Text
                        style={[
                          styles.phaseExamTitle,
                          {
                            color: phasePassed
                              ? theme.olive
                              : allChaptersPassed && isPhaseUnlocked
                                ? theme.textPrimary
                                : theme.textMuted,
                          },
                        ]}
                      >
                        Fasetoets {phase.id} · {phase.title}
                      </Text>

                      {phasePassed ? (
                        <Text style={[styles.tag, { color: theme.olive }]}>
                          {phaseExamBestScore ?? 100}%
                        </Text>
                      ) : isPhaseExamUnlocked ? (
                        <Text style={[styles.tag, { color: theme.primary }]}>Start</Text>
                      ) : (
                        <View style={styles.phaseLockedMeta}>
                          <Lock size={11} color={theme.textMuted} />
                          <Text style={[styles.phaseMetaTag, { color: theme.textMuted }]}>
                            20 vragen
                          </Text>
                        </View>
                      )}
                    </Pressable>
                  )}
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
        hasStudyNotes={selectedChapter ? lessonIdsWithNotes.has(selectedChapter.id) : false}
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
        onOpenStudyNotes={(id) => {
          closeModal();
          Haptics.selectionAsync();
          router.push(`/chapter-notes/${id}` as any);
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
  phaseLockedMeta: { flexDirection: "row", alignItems: "center", gap: 4, marginLeft: 8 },
  phaseMetaTag: { fontFamily: "NotoSans-Regular", fontSize: 12 },
  alphabetBanner: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 18,
    gap: 12,
  },
  alphabetGlyphBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  alphabetGlyph: {
    fontFamily: "NotoSansSyriacWestern-Regular",
    fontSize: 26,
    lineHeight: 40,
    paddingHorizontal: 6,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  alphabetMeta: {
    flex: 1,
  },
  alphabetTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 15,
  },
  alphabetSub: {
    fontFamily: "NotoSans-Regular",
    fontSize: 12,
    marginTop: 2,
  },
  partHeader: {
    fontFamily: "NotoSans-Bold",
    fontSize: 11,
    letterSpacing: 1.2,
    marginTop: 4,
    marginBottom: 8,
  },
  activeNotesChip: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 5,
    marginTop: 4,
    marginBottom: 4,
  },
  activeNotesText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 11,
  },
});
