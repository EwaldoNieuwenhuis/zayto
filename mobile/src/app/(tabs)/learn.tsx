import React, { useCallback, useMemo, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import {
  Award,
  BookOpen,
  Check,
  ClipboardCheck,
  Play,
  RefreshCw,
  Volume2,
  X,
} from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../theme/colors";
import { padSertoText } from "../../theme/typography";
import {
  getAllLessonsWithProgress,
  getWordsForLesson,
  LessonWithProgress,
} from "../../db/queries/lessons";
import { ExamResultRow, getAllExamResults } from "../../db/queries/exams";
import { WordRow } from "../../db/schema";
import {
  getLessonRoundMeta,
  getShortLessonTitle,
  LEARNING_PHASES,
} from "../../engine/learningPathMeta";
import {
  cleanLatinDisplay,
  cleanSertoDisplay,
} from "../../engine/suraytLinguistics";
import { suraytAudio } from "../../engine/audio";

export default function LearnPathScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const [lessons, setLessons] = useState<LessonWithProgress[]>([]);
  const [examResults, setExamResults] = useState<Record<string, ExamResultRow>>({});

  // Action Sheet Modal voor afgeronde hoofdstukken
  const [selectedChapter, setSelectedChapter] = useState<LessonWithProgress | null>(null);
  const [wordListMode, setWordListMode] = useState(false);
  const [chapterWords, setChapterWords] = useState<WordRow[]>([]);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      getAllLessonsWithProgress().then((rows) => {
        if (mounted) {
          setLessons(rows);
          setExamResults(getAllExamResults());
        }
      });
      return () => {
        mounted = false;
      };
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

  const openWordListForSelected = () => {
    if (!selectedChapter) return;
    Haptics.selectionAsync();
    const list = getWordsForLesson(selectedChapter.id);
    setChapterWords(list);
    setWordListMode(true);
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

        {/* 2. 4 Rustige Fasen met Hoofdstukken + Fasetoets */}
        {LEARNING_PHASES.map((phase) => {
          const phaseLessons = lessons.filter(
            (l) => l.orderIndex >= phase.minOrder && l.orderIndex <= phase.maxOrder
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
                    {/* Linker pad */}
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
                              borderColor: isReadyForExam ? theme.primary : theme.border,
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

                    {/* Rechter inhoud */}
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
                            <Text style={styles.activeSubtitle} numberOfLines={1}>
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
                                  {roundMeta.completedRounds}/{roundMeta.totalRounds}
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
                            <Text
                              style={[styles.scoreTag, { color: theme.olive }]}
                            >
                              {lesson.bestExamScore}%
                            </Text>
                          )}

                          {isReadyForExam && (
                            <Text
                              style={[styles.inProgressTag, { color: theme.primary }]}
                            >
                              Toets
                            </Text>
                          )}

                          {!isPassed &&
                            !isReadyForExam &&
                            lesson.learnedWords > 0 && (
                              <Text
                                style={[
                                  styles.inProgressTag,
                                  { color: theme.primary },
                                ]}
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

              {/* Fasetoets-halte onderaan de fase */}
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
                  <View style={[styles.railHalf, { backgroundColor: "transparent" }]} />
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
                      <Text style={[styles.scoreTag, { color: theme.olive }]}>
                        {phaseExam?.bestScore ?? 100}%
                      </Text>
                    ) : allChaptersPassed ? (
                      <Text style={[styles.inProgressTag, { color: theme.primary }]}>
                        Start
                      </Text>
                    ) : (
                      <Text style={[styles.phaseMetaTag, { color: theme.textMuted }]}>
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

      {/* Compacte Action Sheet Modal voor afgeronde hoofdstukken */}
      <Modal
        visible={selectedChapter !== null}
        transparent
        animationType="fade"
        onRequestClose={closeModal}
      >
        <Pressable style={styles.modalBackdrop} onPress={closeModal}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.sheetCard,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
          >
            {selectedChapter && !wordListMode && (
              <>
                <View style={styles.sheetHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.sheetTitle, { color: theme.textPrimary }]}>
                      {getShortLessonTitle(
                        selectedChapter.orderIndex,
                        selectedChapter.titleNl
                      )}
                    </Text>
                    <Text style={[styles.sheetSub, { color: theme.textSecondary }]}>
                      Hoofdstuk {selectedChapter.orderIndex} ·{" "}
                      {selectedChapter.totalWords} woorden
                      {selectedChapter.bestExamScore !== null
                        ? ` · Record: ${selectedChapter.bestExamScore}%`
                        : ""}
                    </Text>
                  </View>
                  <Pressable onPress={closeModal} hitSlop={10}>
                    <X size={20} color={theme.textSecondary} />
                  </Pressable>
                </View>

                <Pressable
                  onPress={() => {
                    const id = selectedChapter.id;
                    closeModal();
                    router.push(`/lesson/${id}?mode=refresh` as any);
                  }}
                  style={({ pressed }) => [
                    styles.sheetAction,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <RefreshCw size={20} color={theme.primary} />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[styles.sheetActionTitle, { color: theme.textPrimary }]}
                    >
                      Snel opfrissen
                    </Text>
                    <Text
                      style={[styles.sheetActionSub, { color: theme.textSecondary }]}
                    >
                      8 vragen zonder intro-kaarten
                    </Text>
                  </View>
                </Pressable>

                <Pressable
                  onPress={() => {
                    const id = selectedChapter.id;
                    closeModal();
                    openExam(`chapter_${id}`);
                  }}
                  style={({ pressed }) => [
                    styles.sheetAction,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <ClipboardCheck size={20} color={theme.olive} />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[styles.sheetActionTitle, { color: theme.textPrimary }]}
                    >
                      Hoofdstuktoets opnieuw
                    </Text>
                    <Text
                      style={[styles.sheetActionSub, { color: theme.textSecondary }]}
                    >
                      {selectedChapter.bestExamScore !== null
                        ? `Huidig record: ${selectedChapter.bestExamScore}%`
                        : "12 vragen · Verbeter je score"}
                    </Text>
                  </View>
                </Pressable>

                <Pressable
                  onPress={openWordListForSelected}
                  style={({ pressed }) => [
                    styles.sheetAction,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <BookOpen size={20} color={theme.textSecondary} />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[styles.sheetActionTitle, { color: theme.textPrimary }]}
                    >
                      Woordenlijst van dit hoofdstuk
                    </Text>
                    <Text
                      style={[styles.sheetActionSub, { color: theme.textSecondary }]}
                    >
                      Bekijk alle {selectedChapter.totalWords} woorden met audio
                    </Text>
                  </View>
                </Pressable>
              </>
            )}

            {selectedChapter && wordListMode && (
              <View style={styles.wordListContainer}>
                <View style={styles.sheetHeader}>
                  <Text style={[styles.sheetTitle, { color: theme.textPrimary }]}>
                    Woordenlijst ·{" "}
                    {getShortLessonTitle(
                      selectedChapter.orderIndex,
                      selectedChapter.titleNl
                    )}
                  </Text>
                  <Pressable onPress={closeModal} hitSlop={10}>
                    <X size={20} color={theme.textSecondary} />
                  </Pressable>
                </View>

                <FlatList
                  data={chapterWords}
                  keyExtractor={(item) => item.id}
                  showsVerticalScrollIndicator={false}
                  renderItem={({ item }) => (
                    <View
                      style={[
                        styles.wordRow,
                        { borderBottomColor: theme.border },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[styles.wordNl, { color: theme.textPrimary }]}
                        >
                          {item.translationNl}
                        </Text>
                        <Text
                          style={[styles.wordLat, { color: theme.textSecondary }]}
                        >
                          {cleanLatinDisplay(item.suraytLat)}
                        </Text>
                      </View>

                      <Text
                        style={[styles.wordSerto, { color: theme.textPrimary }]}
                      >
                        {padSertoText(cleanSertoDisplay(item.suraytSerto))}
                      </Text>

                      {item.audioUrl && (
                        <Pressable
                          onPress={() =>
                            suraytAudio.playPronunciation(item.id, item.audioUrl)
                          }
                          style={[
                            styles.wordAudioBtn,
                            { backgroundColor: theme.primarySoft },
                          ]}
                        >
                          <Volume2 size={16} color={theme.primary} />
                        </Pressable>
                      )}
                    </View>
                  )}
                />
              </View>
            )}
          </Pressable>
        </Pressable>
      </Modal>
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
    color: "rgba(255, 255, 255, 0.85)",
    marginTop: 2,
  },
  activeSubtitleSerto: {
    fontFamily: "NotoSansSyriacWestern-Regular",
    fontSize: 18,
    color: "rgba(255, 255, 255, 0.95)",
    writingDirection: "rtl",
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
  },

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
  scoreTag: {
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
    marginLeft: 8,
  },
  phaseExamRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 11,
    paddingRight: 6,
  },
  phaseExamTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 14,
    flex: 1,
  },
  phaseMetaTag: {
    fontFamily: "NotoSans-Regular",
    fontSize: 12,
    marginLeft: 8,
  },

  /* Action Sheet Modal */
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    justifyContent: "flex-end",
  },
  sheetCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: 20,
    paddingBottom: 28,
    maxHeight: "82%",
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
    gap: 12,
  },
  sheetTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 18,
  },
  sheetSub: {
    fontFamily: "NotoSans-Regular",
    fontSize: 13,
    marginTop: 2,
  },
  sheetAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 15,
    borderRadius: 15,
    borderWidth: 1,
    marginBottom: 10,
  },
  sheetActionTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 15,
  },
  sheetActionSub: {
    fontFamily: "NotoSans-Regular",
    fontSize: 12,
    marginTop: 2,
  },

  wordListContainer: {
    maxHeight: 460,
  },
  wordRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  wordNl: {
    fontFamily: "NotoSans-Bold",
    fontSize: 14,
  },
  wordLat: {
    fontFamily: "NotoSans-Regular",
    fontSize: 12,
    marginTop: 2,
  },
  wordSerto: {
    fontFamily: "NotoSansSyriacWestern-Regular",
    fontSize: 22,
    lineHeight: 38,
    writingDirection: "rtl",
    includeFontPadding: true,
    paddingHorizontal: 8,
    flexShrink: 0,
  },
  wordAudioBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
});
