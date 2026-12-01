import React from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AlertTriangle, Clock, Lock, ShieldAlert, X } from "lucide-react-native";
import { useSuryoyeTheme } from "../../theme/colors";
import { DualScriptText } from "../../components/typography/DualScriptText";
import { SertoTileBuilder } from "../../components/exercises/SertoTileBuilder";
import { PhoneticTypeInput } from "../../components/exercises/PhoneticTypeInput";
import { useKeyboardHeight } from "../../hooks/useKeyboardHeight";
import { examRepository, lessonRepository } from "../../core/db/repositories";
import { getShortLessonTitle } from "../../engine/learningPathMeta";
import { resolveLearningProgress } from "../../engine/learningProgress";
import { AudioPromptCard } from "../quiz/components/AudioPromptCard";
import { QuizOptionList } from "../quiz/components/QuizOptionList";
import { ExamGateView } from "./components/ExamGateView";
import { ExamReportView } from "./components/ExamReportView";
import { MAX_AUDIO_PLAYS_PER_QUESTION, useExamController } from "./hooks/useExamController";
import { useExamProctoring } from "./hooks/useExamProctoring";

function formatTime(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export default function ExamScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const { key } = useLocalSearchParams<{ key: string }>();
  const examKey = typeof key === "string" ? key : "";

  const ctrl = useExamController(examKey);
  const { isPrivacyShielded, isSplitScreenBlocked } = useExamProctoring({
    active: ctrl.isActive,
    onReplaceCurrentQuestion: ctrl.replaceCurrentQuestion,
    onBackgroundStrike: ctrl.handleBackgroundStrike,
    onConfirmAbort: ctrl.confirmAbort,
  });

  const { keyboardHeightSv } = useKeyboardHeight();
  const keyboardLiftStyle = useAnimatedStyle(() => ({
    paddingBottom: keyboardHeightSv.value,
  }));

  const openRemediation = () => {
    const target = ctrl.targetLessonId || ctrl.parsed?.targetId || "";
    router.replace(
      `/lesson/${encodeURIComponent(target)}?mode=remediation&examKey=${encodeURIComponent(examKey)}` as any
    );
  };

  if (ctrl.loading) {
    return (
      <SafeAreaView style={[styles.centerScreen, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </SafeAreaView>
    );
  }

  if (ctrl.lockMessageNl) {
    return (
      <SafeAreaView style={[styles.centerScreen, { backgroundColor: theme.background }]}>
        <Lock size={44} color={theme.primary} />
        <Text style={[styles.emptyTitle, { color: theme.textPrimary, marginTop: 12 }]}>
          Toets vergrendeld
        </Text>
        <Text
          style={{
            color: theme.textSecondary,
            textAlign: "center",
            marginTop: 8,
            paddingHorizontal: 24,
            fontSize: 14,
            lineHeight: 20,
          }}
        >
          {ctrl.lockMessageNl}
        </Text>
        <Pressable
          onPress={() => router.back()}
          style={[styles.backBtn, { backgroundColor: theme.primary, marginTop: 20 }]}
        >
          <Text style={styles.backBtnText}>Terug</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  if (ctrl.needsRemediationGate) {
    return (
      <ExamGateView
        examTitle={ctrl.examTitle}
        onStartRemediation={openRemediation}
        onBack={() => router.back()}
      />
    );
  }

  if (ctrl.evaluation) {
    let nextActionLabel: string | undefined;
    let onNextAction: (() => void) | undefined;

    if (ctrl.evaluation.passed) {
      const nextProgress = resolveLearningProgress(
        lessonRepository.getAllWithProgress(),
        examRepository.getAllResults(),
        examRepository.getActiveSessionSummaries()
      );
      const next = nextProgress.primaryAction;
      if (next?.kind === "phase_exam") {
        nextActionLabel = next.needsRemediation
          ? `Oefen fouten · Fasetoets ${next.phase.id}`
          : `Start Fasetoets ${next.phase.id}`;
        onNextAction = () =>
          router.replace(
            (next.needsRemediation
              ? `/lesson/${next.remediationTargetLessonId}?mode=remediation&examKey=${encodeURIComponent(next.examKey)}`
              : `/exam/${next.examKey}`) as any
          );
      } else if (next?.kind === "chapter_exam") {
        const shortTitle = getShortLessonTitle(next.lesson.orderIndex, next.lesson.titleNl);
        nextActionLabel = `Hoofdstuktoets · ${shortTitle}`;
        onNextAction = () => router.replace(`/exam/${next.examKey}` as any);
      } else if (next?.kind === "lesson") {
        const shortTitle = getShortLessonTitle(next.lesson.orderIndex, next.lesson.titleNl);
        nextActionLabel = `Volgende les · ${shortTitle}`;
        onNextAction = () => router.replace(`/lesson/${next.lesson.id}` as any);
      } else if (next?.kind === "completed") {
        nextActionLabel = "Oefen flashcards";
        onNextAction = () => router.replace("/(tabs)/review" as any);
      }
    }

    return (
      <ExamReportView
        examTitle={ctrl.examTitle}
        evaluation={ctrl.evaluation}
        abortReason={ctrl.abortReason}
        onStartRemediation={openRemediation}
        nextActionLabel={nextActionLabel}
        onNextAction={onNextAction}
        onBack={() => router.back()}
      />
    );
  }

  const q = ctrl.currentQuestion;
  if (!q) {
    return (
      <SafeAreaView style={[styles.centerScreen, { backgroundColor: theme.background }]}>
        <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
          Kon deze toets niet laden.
        </Text>
        <Pressable
          onPress={() => router.back()}
          style={[styles.backBtn, { backgroundColor: theme.primary }]}
        >
          <Text style={styles.backBtnText}>Terug</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const progressPct = Math.round(((ctrl.currentIndex + 1) / ctrl.questions.length) * 100);
  const playsLeft = Math.max(0, MAX_AUDIO_PLAYS_PER_QUESTION - ctrl.audioPlaysUsed);

  const promptLabels: Record<typeof q.type, string> = {
    serto_only_to_nl: "Lees het Serto en kies de vertaling",
    audio_only: "Luister goed en kies de vertaling",
    dialogue_listen: "Dialoog · Wat hoor je?",
    nl_to_surayt_type: "Typ het Surayt-woord",
    serto_tile_build: "Bouw het woord in Serto",
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.background }]}
      edges={["top", "bottom"]}
    >
      <Animated.View style={[styles.container, keyboardLiftStyle]}>
        <View style={styles.topBar}>
          <Pressable onPress={ctrl.confirmAbort} hitSlop={10} style={styles.closeBtn}>
            <X size={22} color={theme.textSecondary} />
          </Pressable>

          <View style={[styles.progressTrack, { backgroundColor: theme.surface }]}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${Math.max(4, progressPct)}%`,
                  backgroundColor: theme.primary,
                },
              ]}
            />
          </View>

          <View
            style={[
              styles.timerPill,
              {
                backgroundColor: ctrl.remainingSec <= 30 ? theme.primarySoft : theme.surface,
              },
            ]}
          >
            <Clock size={14} color={ctrl.remainingSec <= 30 ? theme.error : theme.textSecondary} />
            <Text
              selectable={false}
              style={[
                styles.timerText,
                {
                  color: ctrl.remainingSec <= 30 ? theme.error : theme.textSecondary,
                },
              ]}
            >
              {formatTime(ctrl.remainingSec)}
            </Text>
          </View>
        </View>

        <View style={styles.metaRow}>
          <Text
            selectable={false}
            style={[styles.metaTitle, { color: theme.textMuted }]}
            numberOfLines={1}
          >
            {ctrl.examTitle}
          </Text>
          <Text selectable={false} style={[styles.metaCount, { color: theme.textMuted }]}>
            {ctrl.currentIndex + 1} / {ctrl.questions.length}
          </Text>
        </View>

        {ctrl.warningBanner && (
          <View
            style={[
              styles.warningBanner,
              { backgroundColor: theme.primarySoft, borderColor: theme.error },
            ]}
          >
            <AlertTriangle size={16} color={theme.error} />
            <Text selectable={false} style={[styles.warningText, { color: theme.error }]}>
              {ctrl.warningBanner}
            </Text>
          </View>
        )}

        <ScrollView
          contentContainerStyle={styles.stageContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Text selectable={false} style={[styles.promptLabel, { color: theme.textSecondary }]}>
            {promptLabels[q.type]}
          </Text>

          {q.type === "serto_only_to_nl" && (
            <View
              style={[
                styles.stimulusCard,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                },
              ]}
            >
              <DualScriptText
                serto={q.word.suraytSerto}
                forceMode="serto_only"
                variant="hero"
                bold
                align="center"
              />
            </View>
          )}

          {(q.type === "audio_only" || q.type === "dialogue_listen") && (
            <AudioPromptCard
              examMode
              playsLeft={playsLeft}
              onPlayNormal={ctrl.handlePlayExamAudio}
            />
          )}

          {q.options.length > 0 && (
            <QuizOptionList
              options={q.options}
              examMode
              onSelect={(opt) => ctrl.submitAnswer(opt.isCorrect)}
            />
          )}

          {q.type === "nl_to_surayt_type" && (
            <PhoneticTypeInput
              key={q.id}
              word={q.word}
              disabled={false}
              examMode
              keepKeyboardOpen={ctrl.questions[ctrl.currentIndex + 1]?.type === "nl_to_surayt_type"}
              onSubmit={(res) => ctrl.submitAnswer(res.isCorrect)}
            />
          )}

          {q.type === "serto_tile_build" && (
            <SertoTileBuilder
              key={q.id}
              word={q.word}
              disabled={false}
              examMode
              extraDistractorTiles={q.extraDistractorTiles}
              onSubmit={(ok) => ctrl.submitAnswer(ok)}
            />
          )}
        </ScrollView>
      </Animated.View>

      {isPrivacyShielded && (
        <View style={[styles.shieldOverlay, { backgroundColor: theme.background }]}>
          <Lock size={36} color={theme.primary} />
          <Text style={[styles.shieldTitle, { color: theme.textPrimary }]}>Toets gepauzeerd</Text>
        </View>
      )}

      {isSplitScreenBlocked && (
        <View style={[styles.shieldOverlay, { backgroundColor: theme.background }]}>
          <ShieldAlert size={38} color={theme.error} />
          <Text style={[styles.shieldTitle, { color: theme.textPrimary }]}>
            Sluit split-screen om verder te gaan
          </Text>
          <Text style={[styles.shieldSub, { color: theme.textSecondary }]}>
            Tijdens een toets moet Zayto op volledig scherm openstaan.
          </Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  centerScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  emptyTitle: { fontFamily: "NotoSans-Bold", fontSize: 18, marginBottom: 14 },
  backBtn: { paddingVertical: 12, paddingHorizontal: 24, borderRadius: 12 },
  backBtnText: { fontFamily: "NotoSans-Bold", color: "#FFFFFF", fontSize: 15 },
  container: { flex: 1, width: "100%", maxWidth: 640, alignSelf: "center" },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 6,
    gap: 12,
  },
  closeBtn: { padding: 4 },
  progressTrack: { flex: 1, height: 8, borderRadius: 999, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 999 },
  timerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  timerText: { fontFamily: "NotoSans-Bold", fontSize: 13 },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  metaTitle: { fontFamily: "NotoSans-Bold", fontSize: 12, flex: 1, paddingRight: 10 },
  metaCount: { fontFamily: "NotoSans-Bold", fontSize: 12 },
  warningBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 18,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  warningText: { fontFamily: "NotoSans-Regular", fontSize: 12, flex: 1, lineHeight: 17 },
  stageContent: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 32 },
  promptLabel: {
    fontFamily: "NotoSans-Bold",
    fontSize: 14,
    textAlign: "center",
    marginBottom: 18,
  },
  stimulusCard: {
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: "center",
    marginBottom: 20,
  },
  shieldOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
    zIndex: 99,
  },
  shieldTitle: { fontFamily: "NotoSans-Bold", fontSize: 20, marginTop: 14, textAlign: "center" },
  shieldSub: {
    fontFamily: "NotoSans-Regular",
    fontSize: 14,
    marginTop: 8,
    textAlign: "center",
    lineHeight: 20,
  },
});
