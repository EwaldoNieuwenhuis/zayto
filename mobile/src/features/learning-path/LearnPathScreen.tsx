import React, { useCallback, useMemo, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Award, Check, ClipboardCheck, Lock, Play } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../theme/colors";
import { padSertoText } from "../../theme/typography";
import {
  analyticsRepository,
  examRepository,
  lessonRepository,
  LessonWithProgress,
  studyContentRepository,
  wordRepository,
} from "../../core/db/repositories";
import { WordRow } from "../../db/schema";
import {
  getDisplayPhaseNumber,
  getLessonRoundMeta,
  getShortLessonTitle,
} from "../../engine/learningPathMeta";
import { LearningProgressSnapshot, resolveLearningProgress } from "../../engine/learningProgress";
import { cleanSertoDisplay } from "../../engine/suraytLinguistics";
import { ChapterActionModal } from "./components/ChapterActionModal";
import { LearnPathScriptPhase } from "./components/LearnPathScriptPhase";
import { ScriptLessonActionModal } from "./components/ScriptLessonActionModal";
import {
  resolveScriptPhaseSummary,
  ScriptLessonId,
  ScriptLessonStatusItem,
  ScriptPhaseSummary,
} from "../alphabet/engine/scriptCurriculum";
import { SCRIPT_PHASE_EXAM_KEY } from "../alphabet/engine/scriptExamEngine";

function readLearnPathSnapshot(scriptSummary: ScriptPhaseSummary): LearningProgressSnapshot {
  const lessons = lessonRepository.getAllWithProgress();
  const examResults = examRepository.getAllResults();
  const activeSessions = examRepository.getActiveSessionSummaries();
  return resolveLearningProgress(lessons, examResults, activeSessions, Date.now(), scriptSummary);
}

export default function LearnPathScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const [scriptSummary, setScriptSummary] = useState<ScriptPhaseSummary>(() =>
    resolveScriptPhaseSummary(
      studyContentRepository.getScriptLessonProgress(),
      studyContentRepository.isScriptPhaseSkipped(),
      examRepository.getResult(SCRIPT_PHASE_EXAM_KEY)
    )
  );
  const [scriptMasteryCounts, setScriptMasteryCounts] = useState(() => {
    const m = analyticsRepository.getScriptMasteryBreakdown();
    return { mastered: m.masteredTotal, total: m.totalItems };
  });
  const [selectedScriptLesson, setSelectedScriptLesson] = useState<ScriptLessonStatusItem | null>(
    null
  );
  const [progress, setProgress] = useState<LearningProgressSnapshot>(() =>
    readLearnPathSnapshot(scriptSummary)
  );

  const [selectedChapter, setSelectedChapter] = useState<LessonWithProgress | null>(null);
  const [wordListMode, setWordListMode] = useState(false);
  const [chapterWords, setChapterWords] = useState<WordRow[]>([]);
  const [alphabetQuizBest, setAlphabetQuizBest] = useState<number | null>(() =>
    studyContentRepository.getAlphabetQuizBestScore()
  );

  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const phaseYMapRef = useRef<Record<number, number>>({});
  const lessonYMapRef = useRef<Record<string, { phaseId: number; y: number }>>({});
  const pendingAutoScrollRef = useRef<{ lessonId: string; orderIndex: number } | null>(null);
  const hasAutoScrolledRef = useRef(false);

  const tryPerformAutoScroll = useCallback(() => {
    if (hasAutoScrolledRef.current) return;
    const target = pendingAutoScrollRef.current;
    if (!target || target.orderIndex <= 2) return;
    const lessonLoc = lessonYMapRef.current[target.lessonId];
    if (!lessonLoc) return;
    const phaseY = phaseYMapRef.current[lessonLoc.phaseId];
    if (typeof phaseY !== "number") return;
    hasAutoScrolledRef.current = true;
    scrollViewRef.current?.scrollTo({
      y: Math.max(0, phaseY + lessonLoc.y - 120),
      animated: true,
    });
  }, []);

  const allGrammar = useMemo(() => studyContentRepository.getAllGrammarSections(), []);
  const allCulture = useMemo(() => studyContentRepository.getAllCultureNotes(), []);

  const lessonIdsWithNotes = useMemo(() => {
    const ids = new Set<string>();
    for (const g of allGrammar) {
      if (g.lessonId) ids.add(g.lessonId);
    }
    for (const c of allCulture) {
      if (c.lessonId) ids.add(c.lessonId);
    }
    return ids;
  }, [allGrammar, allCulture]);

  useFocusEffect(
    useCallback(() => {
      const nextScriptSummary = resolveScriptPhaseSummary(
        studyContentRepository.getScriptLessonProgress(),
        studyContentRepository.isScriptPhaseSkipped(),
        examRepository.getResult(SCRIPT_PHASE_EXAM_KEY)
      );
      const next = readLearnPathSnapshot(nextScriptSummary);
      const nextMastery = analyticsRepository.getScriptMasteryBreakdown();
      setScriptSummary(nextScriptSummary);
      setScriptMasteryCounts({
        mastered: nextMastery.masteredTotal,
        total: nextMastery.totalItems,
      });
      setProgress(next);
      setAlphabetQuizBest(studyContentRepository.getAlphabetQuizBestScore());
      if (next.activeLessonId && !hasAutoScrolledRef.current) {
        const activeLesson = next.phases
          .flatMap((p) => p.lessons)
          .find((l) => l.id === next.activeLessonId);
        if (activeLesson && activeLesson.orderIndex > 2) {
          pendingAutoScrollRef.current = {
            lessonId: activeLesson.id,
            orderIndex: activeLesson.orderIndex,
          };
          tryPerformAutoScroll();
        }
      }
    }, [tryPerformAutoScroll])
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
      if (lockInfo.reason === "script_phase_incomplete") {
        const primaryAction = scriptSummary.phaseExamNeedsRemediation
          ? {
              text: "Oefen zwakke punten",
              onPress: () => handleOpenScriptRemediation(),
            }
          : scriptSummary.isPhaseExamReady
            ? {
                text: "Start Fasetoets 1",
                onPress: () => handleOpenScriptPhaseExam(),
              }
            : {
                text: "Start Het Schrift",
                onPress: () =>
                  handleOpenScriptLesson(scriptSummary.activeLesson?.id ?? "script_01_letters_a"),
              };

        Alert.alert(
          "Rond eerst Deel 1 af",
          lockInfo.messageNl ??
            (scriptSummary.isPlacementRelevant
              ? "Rond eerst Deel 1 (Het Schrift) en Fasetoets 1 af, of haal de plaatsingstoets."
              : "Rond eerst Fasetoets 1 (Het Schrift) af om Deel 2 vrij te spelen."),
          [
            { text: "Annuleren", style: "cancel" },
            ...(scriptSummary.isPlacementRelevant
              ? [
                  {
                    text: "Plaatsingstoets",
                    onPress: () => router.push("/alphabet/exam?mode=placement" as any),
                  },
                ]
              : []),
            primaryAction,
          ]
        );
        return;
      }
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

  const handleOpenScriptLesson = async (lessonId: ScriptLessonId) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push(`/alphabet/lesson/${lessonId}` as any);
  };

  const handleOpenPlacement = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push("/alphabet/exam?mode=placement" as any);
  };

  const handleOpenScriptPhaseExam = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push("/alphabet/exam?mode=phase" as any);
  };

  const handleOpenScriptRemediation = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push(
      `/alphabet/lesson/script_01_letters_a?mode=remediation&examKey=${SCRIPT_PHASE_EXAM_KEY}` as any
    );
  };

  const closeModal = () => {
    setSelectedChapter(null);
    setWordListMode(false);
    setChapterWords([]);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={["top"]}>
      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topHeader}>
          <Text style={[styles.screenTitle, { color: theme.textPrimary }]}>Leerpad</Text>
          <Text style={[styles.counterSub, { color: theme.textSecondary }]}>
            {progress.isScriptGateActive
              ? `Deel 1: ${scriptSummary.completedCount}/${scriptSummary.totalCount} lessen voor Fasetoets 1`
              : scriptSummary.isPhaseFullyPassed
                ? `${progress.passedChaptersCount} van ${progress.totalChaptersCount || 24} hoofdstukken (Schrift behaald)`
                : `${progress.passedChaptersCount} van ${progress.totalChaptersCount || 24} hoofdstukken behaald`}
          </Text>
        </View>

        <LearnPathScriptPhase
          summary={scriptSummary}
          showActiveHighlight={progress.isScriptGateActive}
          isPhaseExamActive={progress.activePhaseExamKey === SCRIPT_PHASE_EXAM_KEY}
          scriptMasteredCount={scriptMasteryCounts.mastered}
          scriptTotalCount={scriptMasteryCounts.total}
          onOpenScriptLesson={handleOpenScriptLesson}
          onOpenCompletedLesson={setSelectedScriptLesson}
          onOpenPhaseExam={handleOpenScriptPhaseExam}
          onOpenRemediation={handleOpenScriptRemediation}
          onOpenPlacement={handleOpenPlacement}
        />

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
          const displayPhaseNum = getDisplayPhaseNumber(phase.id);
          const isPhaseLockedForDisplay =
            !isPhaseUnlocked || (phase.id === 1 && progress.isScriptGateActive);
          const isPhaseExamActive = progress.activePhaseExamKey === phaseExamKey;
          const lastPhaseLessonId = phaseLessons[phaseLessons.length - 1]?.id ?? "";

          return (
            <View
              key={phase.id}
              style={styles.phaseSection}
              onLayout={(e) => {
                phaseYMapRef.current[phase.id] = e.nativeEvent.layout.y;
                tryPerformAutoScroll();
              }}
            >
              {phase.id === 1 && (
                <Text style={[styles.partHeader, { color: theme.primary }]}>
                  DEEL 2: BASISCURSUS
                </Text>
              )}
              {phase.id === 5 && (
                <Text style={[styles.partHeader, { color: theme.primary }]}>
                  DEEL 3: VERDIEPING
                </Text>
              )}
              <View style={styles.phaseLabelRow}>
                <Text style={[styles.phaseLabel, { color: theme.textMuted }]}>
                  FASE {displayPhaseNum}: {phase.title.toUpperCase()}
                </Text>
                {isPhaseLockedForDisplay && (
                  <View style={[styles.phaseLockedBadge, { backgroundColor: theme.surface }]}>
                    <Lock size={10} color={theme.textMuted} />
                    <Text style={[styles.phaseLockedBadgeText, { color: theme.textMuted }]}>
                      Vergrendeld
                    </Text>
                  </View>
                )}
              </View>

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
                  <View
                    key={lesson.id}
                    style={styles.stopRow}
                    onLayout={(e) => {
                      lessonYMapRef.current[lesson.id] = {
                        phaseId: phase.id,
                        y: e.nativeEvent.layout.y,
                      };
                      tryPerformAutoScroll();
                    }}
                  >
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
                        <View
                          style={[
                            styles.activeCardShell,
                            {
                              backgroundColor: isNeedsRemediation
                                ? theme.terracotta
                                : theme.primary,
                            },
                          ]}
                        >
                          <Pressable
                            onPress={() => handleTapChapter(lesson)}
                            style={({ pressed }) => [
                              styles.activeBarInner,
                              {
                                opacity: pressed ? 0.9 : 1,
                              },
                            ]}
                          >
                            <View style={styles.activeTextWrap}>
                              <Text style={styles.activeTitle} numberOfLines={1}>
                                {isNeedsRemediation
                                  ? `Fouten oefenen: ${shortTitle}`
                                  : isReadyForExam
                                    ? `Hoofdstuktoets: ${shortTitle}`
                                    : shortTitle}
                              </Text>
                              <Text style={styles.activeSubtitle} numberOfLines={1}>
                                {isNeedsRemediation ? (
                                  "5 fouten oefenen voor herkansing"
                                ) : isReadyForExam ? (
                                  "12 vragen, bewijs je beheersing"
                                ) : (
                                  <>
                                    <Text style={styles.activeSubtitleSerto}>
                                      {padSertoText(cleanSertoDisplay(lesson.titleSuraytSerto))}
                                    </Text>
                                    {`  (${lesson.titleSuraytLat})`}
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
                                    Ronde {roundMeta.currentRound}/{roundMeta.totalRounds} (
                                    {lesson.learnedWords}/{lesson.totalWords})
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
                        styles.activeCardShell,
                        styles.activeBarInner,
                        {
                          backgroundColor: theme.saffron,
                          opacity: pressed ? 0.93 : 1,
                          transform: [{ scale: pressed ? 0.985 : 1 }],
                        },
                      ]}
                    >
                      <View style={styles.activeTextWrap}>
                        <Text style={[styles.activeTitle, { color: "#231F1C" }]} numberOfLines={1}>
                          Fasetoets {displayPhaseNum}: {phase.title}
                        </Text>
                        <Text
                          style={[styles.activeSubtitle, { color: "rgba(35, 31, 28, 0.8)" }]}
                          numberOfLines={1}
                        >
                          {phaseExamNeedsRemediation
                            ? "5 fouten oefenen voor herkansing"
                            : "20 vragen → Rond deze fase af"}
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
                        Fasetoets {displayPhaseNum}: {phase.title}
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
        alphabetActionLabel={
          selectedChapter?.orderIndex === 1
            ? "31 Letters & verbindingsvormen"
            : selectedChapter?.orderIndex === 2
              ? "20 Klinkers & Zow'e"
              : null
        }
        alphabetActionSub={
          alphabetQuizBest !== null
            ? `Alfabet-overzicht & audio (beste quiz: ${alphabetQuizBest}%)`
            : "Interactief alfabet-overzicht, vormen & audio"
        }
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
        onOpenAlphabet={() => {
          const targetTab = selectedChapter?.orderIndex === 2 ? "vowels" : "letters";
          closeModal();
          Haptics.selectionAsync();
          router.push(`/alphabet?tab=${targetTab}` as any);
        }}
      />
      <ScriptLessonActionModal
        item={selectedScriptLesson}
        isPhaseExamUnlocked={scriptSummary.isPhaseExamUnlocked}
        onClose={() => setSelectedScriptLesson(null)}
        onRepeatLesson={handleOpenScriptLesson}
        onOpenPhaseExam={handleOpenScriptPhaseExam}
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
    marginBottom: 16,
  },
  screenTitle: { fontFamily: "NotoSans-Bold", fontSize: 24 },
  counterSub: { fontFamily: "NotoSans-Regular", fontSize: 13, marginTop: 2 },
  phaseSection: { marginBottom: 20 },
  phaseLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 8,
    paddingLeft: 4,
  },
  phaseLabel: {
    fontFamily: "NotoSans-Bold",
    fontSize: 11,
    letterSpacing: 1.2,
  },
  phaseLockedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  phaseLockedBadgeText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 10,
    letterSpacing: 0.4,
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
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.94)",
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
  partHeader: {
    fontFamily: "NotoSans-Bold",
    fontSize: 11,
    letterSpacing: 1.2,
    marginTop: 4,
    marginBottom: 8,
  },
});
