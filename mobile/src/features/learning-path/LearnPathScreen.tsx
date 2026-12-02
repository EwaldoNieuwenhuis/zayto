import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  Alert,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { ArrowDown, ArrowUp } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../theme/colors";
import { SURAYT_FONTS } from "../../theme/typography";
import {
  analyticsRepository,
  examRepository,
  lessonRepository,
  LessonWithProgress,
  studyContentRepository,
  wordRepository,
} from "../../core/db/repositories";
import { WordRow } from "../../db/schema";
import { LearningProgressSnapshot, resolveLearningProgress } from "../../engine/learningProgress";
import {
  buildCurriculumParts,
  buildLearnPathHeaderSubtitle,
  getActiveJumpTarget,
} from "./engine/learnPathLayoutModel";
import { ChapterActionModal } from "./components/ChapterActionModal";
import { LearnPathPartSection } from "./components/LearnPathPartSection";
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
  const partYMapRef = useRef<Partial<Record<1 | 2 | 3, number>>>({});
  const activeInPartRef = useRef<{ partNumber: 1 | 2 | 3; y: number; height: number } | null>(null);
  const scrollYRef = useRef(0);
  const viewportHeightRef = useRef(0);
  const hasAutoScrolledRef = useRef(false);
  const [jumpDirection, setJumpDirection] = useState<"up" | "down" | null>(null);

  const curriculumParts = useMemo(() => buildCurriculumParts(progress), [progress]);
  const headerSubtitle = useMemo(
    () => buildLearnPathHeaderSubtitle(progress, scriptSummary),
    [progress, scriptSummary]
  );
  const activeJumpTarget = useMemo(
    () => getActiveJumpTarget(progress, scriptSummary),
    [progress, scriptSummary]
  );

  const computeActiveAbsoluteRect = useCallback((): { y: number; height: number } | null => {
    const active = activeInPartRef.current;
    if (!active) return null;
    const partY = partYMapRef.current[active.partNumber];
    if (typeof partY !== "number") return null;
    return { y: partY + active.y, height: active.height };
  }, []);

  const updateJumpVisibility = useCallback(() => {
    const rect = computeActiveAbsoluteRect();
    const viewH = viewportHeightRef.current;
    if (!rect || viewH <= 0) {
      setJumpDirection(null);
      return;
    }
    const topEdge = scrollYRef.current;
    const bottomEdge = topEdge + viewH;
    const targetTop = rect.y;
    const targetBottom = rect.y + rect.height;

    if (targetBottom < topEdge + 24) {
      setJumpDirection("up");
    } else if (targetTop > bottomEdge - 48) {
      setJumpDirection("down");
    } else {
      setJumpDirection(null);
    }
  }, [computeActiveAbsoluteRect]);

  const tryPerformInitialAutoScroll = useCallback(() => {
    if (hasAutoScrolledRef.current) return;
    const rect = computeActiveAbsoluteRect();
    const viewH = viewportHeightRef.current;
    if (!rect || viewH <= 0) return;

    hasAutoScrolledRef.current = true;
    if (rect.y + rect.height > viewH - 40) {
      scrollViewRef.current?.scrollTo({
        y: Math.max(0, rect.y - 110),
        animated: true,
      });
    }
  }, [computeActiveAbsoluteRect]);

  const handleMeasurePartLayout = useCallback(
    (partNumber: 1 | 2 | 3, y: number) => {
      partYMapRef.current[partNumber] = y;
      tryPerformInitialAutoScroll();
      updateJumpVisibility();
    },
    [tryPerformInitialAutoScroll, updateJumpVisibility]
  );

  const handleMeasureActiveInPart = useCallback(
    (partNumber: 1 | 2 | 3, yRelativeToPart: number, height: number) => {
      activeInPartRef.current = { partNumber, y: yRelativeToPart, height };
      tryPerformInitialAutoScroll();
      updateJumpVisibility();
    },
    [tryPerformInitialAutoScroll, updateJumpVisibility]
  );

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollYRef.current = e.nativeEvent.contentOffset.y;
      viewportHeightRef.current = e.nativeEvent.layoutMeasurement.height;
      updateJumpVisibility();
    },
    [updateJumpVisibility]
  );

  const handleJumpToActive = useCallback(() => {
    const rect = computeActiveAbsoluteRect();
    if (!rect) return;
    Haptics.selectionAsync();
    scrollViewRef.current?.scrollTo({
      y: Math.max(0, rect.y - 110),
      animated: true,
    });
  }, [computeActiveAbsoluteRect]);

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
        onScroll={handleScroll}
        scrollEventThrottle={16}
        onLayout={(e) => {
          viewportHeightRef.current = e.nativeEvent.layout.height;
          tryPerformInitialAutoScroll();
          updateJumpVisibility();
        }}
      >
        <View style={styles.topHeader}>
          <Text style={[styles.screenTitle, { color: theme.textPrimary }]}>Leerpad</Text>
          <Text style={[styles.counterSub, { color: theme.textSecondary }]}>
            {headerSubtitle}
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
          onOpenAlphabetReference={() => router.push("/alphabet?tab=letters" as any)}
          onMeasurePartLayout={handleMeasurePartLayout}
          onMeasureActiveInPart={handleMeasureActiveInPart}
        />

        {curriculumParts.map((part) => (
          <LearnPathPartSection
            key={part.partNumber}
            part={part}
            chapterLocks={progress.chapterLocks}
            activeLessonId={progress.activeLessonId}
            activePhaseExamKey={progress.activePhaseExamKey}
            isScriptGateActive={progress.isScriptGateActive}
            onTapChapter={handleTapChapter}
            onTapPhaseExam={handleTapPhaseExam}
            onMeasurePartLayout={handleMeasurePartLayout}
            onMeasureActiveInPart={handleMeasureActiveInPart}
          />
        ))}
      </ScrollView>

      {jumpDirection !== null && activeJumpTarget !== null && (
        <View style={styles.jumpWrap} pointerEvents="box-none">
          <Pressable
            onPress={handleJumpToActive}
            accessibilityRole="button"
            accessibilityLabel={activeJumpTarget.labelNl}
            style={({ pressed }) => [
              styles.jumpPill,
              {
                backgroundColor: theme.primary,
                opacity: pressed ? 0.88 : 1,
              },
            ]}
          >
            {jumpDirection === "up" ? (
              <ArrowUp size={14} color="#FFFFFF" strokeWidth={2.5} />
            ) : (
              <ArrowDown size={14} color="#FFFFFF" strokeWidth={2.5} />
            )}
            <Text style={styles.jumpPillText} numberOfLines={1}>
              {activeJumpTarget.labelNl}
            </Text>
          </Pressable>
        </View>
      )}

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
    paddingBottom: 64,
  },
  topHeader: {
    marginBottom: 16,
  },
  screenTitle: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 24,
  },
  counterSub: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 13,
    marginTop: 2,
  },
  jumpWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 14,
    alignItems: "center",
    paddingHorizontal: 18,
  },
  jumpPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderRadius: 999,
    paddingHorizontal: 15,
    paddingVertical: 10,
    elevation: 4,
    maxWidth: "92%",
  },
  jumpPillText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
    color: "#FFFFFF",
    flexShrink: 1,
  },
});
