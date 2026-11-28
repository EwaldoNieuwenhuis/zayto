import React from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowRight, Eye, Volume2, X } from "lucide-react-native";
import { useSuryoyeTheme } from "../../theme/colors";
import { DualScriptText } from "../../components/typography/DualScriptText";
import { SertoTileBuilder } from "../../components/exercises/SertoTileBuilder";
import { PhoneticTypeInput } from "../../components/exercises/PhoneticTypeInput";
import { SpeakShadowStep } from "../../components/exercises/SpeakShadowStep";
import { useKeyboardHeight } from "../../hooks/useKeyboardHeight";
import { AudioPromptCard } from "../quiz/components/AudioPromptCard";
import { QuizOptionList } from "../quiz/components/QuizOptionList";
import { QuizFeedbackDock } from "../quiz/components/QuizFeedbackDock";
import { LessonIntroCard } from "./components/LessonIntroCard";
import { LessonSummaryView } from "./components/LessonSummaryView";
import { useLessonController } from "./hooks/useLessonController";

export default function LessonScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const { id, mode, examKey } = useLocalSearchParams<{
    id: string;
    mode?: string;
    examKey?: string;
  }>();

  const ctrl = useLessonController(id, mode, examKey);
  const { keyboardHeightSv } = useKeyboardHeight();
  const keyboardLiftStyle = useAnimatedStyle(() => ({
    paddingBottom: keyboardHeightSv.value,
  }));

  if (ctrl.loading) {
    return (
      <SafeAreaView
        style={[styles.centerScreen, { backgroundColor: theme.background }]}
      >
        <ActivityIndicator size="large" color={theme.primary} />
      </SafeAreaView>
    );
  }

  if (!ctrl.roundData || ctrl.steps.length === 0) {
    return (
      <SafeAreaView
        style={[styles.centerScreen, { backgroundColor: theme.background }]}
      >
        <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
          Geen woorden gevonden voor deze les.
        </Text>
        <Pressable
          onPress={() => router.back()}
          style={[
            styles.primaryBtn,
            { backgroundColor: theme.primary, marginTop: 16 },
          ]}
        >
          <Text style={styles.primaryBtnText}>Terug</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  if (ctrl.isCompleted) {
    const accuracy =
      ctrl.totalQuizAttempts > 0
        ? Math.round((ctrl.correctQuizAttempts / ctrl.totalQuizAttempts) * 100)
        : 100;

    return (
      <LessonSummaryView
        roundData={ctrl.roundData}
        isRemediationMode={ctrl.isRemediationMode}
        isRefreshMode={ctrl.isRefreshMode}
        examKey={examKey}
        accuracy={accuracy}
        sessionXp={ctrl.sessionXp}
        onNextRound={ctrl.loadRound}
        onReturnToExam={() => router.replace(`/exam/${examKey}` as any)}
        onBack={() => router.back()}
      />
    );
  }

  const step = ctrl.currentStep;
  const progressPct = Math.round(
    ((ctrl.currentIdx + (ctrl.isAnswered ? 1 : 0)) / ctrl.steps.length) * 100
  );
  const reps = step?.repetitions ?? 0;

  const getPromptLabel = () => {
    if (!step) return "";
    if (step.isRetry) return "Nog een keer proberen";
    const labels: Record<typeof step.type, string> = {
      intro: "Luister eerst · Nieuw woord",
      speak_shadow: "Spreek na & vergelijk",
      surayt_to_nl: "Kies de juiste vertaling",
      serto_only_to_nl: "Lees het Serto en kies de vertaling",
      nl_to_surayt: "Welk Surayt-woord is dit?",
      nl_to_surayt_type: "Typ het Surayt-woord (fonetisch)",
      serto_tile_build: "Bouw het woord in Serto",
      audio_only: "Luister goed en kies de vertaling",
      dialogue_listen: "Dialoog · Wat hoor je?",
    };
    return labels[step.type];
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.background }]}
      edges={["top", "bottom"]}
    >
      <Animated.View style={[styles.container, keyboardLiftStyle]}>
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={10}
            style={styles.closeBtn}
          >
            <X size={22} color={theme.textSecondary} />
          </Pressable>

          <View
            style={[styles.progressTrack, { backgroundColor: theme.surface }]}
          >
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
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.stageContent,
            step?.type === "nl_to_surayt_type" && styles.stageContentTop,
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={[styles.promptLabel, { color: theme.textSecondary }]}>
            {getPromptLabel()}
          </Text>

          {step?.type === "intro" && (
            <LessonIntroCard
              word={step.word}
              showLatin={ctrl.showIntroLatin}
              onPlayAudio={ctrl.handlePlayAudio}
            />
          )}

          {step?.type === "speak_shadow" && (
            <SpeakShadowStep
              word={step.word}
              onComplete={ctrl.handleSpeakingComplete}
              onSkipSpeakingSession={ctrl.handleSkipSpeakingSession}
            />
          )}

          {step?.type === "serto_tile_build" && (
            <SertoTileBuilder
              word={step.word}
              disabled={ctrl.isAnswered}
              onSubmit={ctrl.handleTileSubmit}
            />
          )}

          {step?.type === "nl_to_surayt_type" && (
            <PhoneticTypeInput
              word={step.word}
              disabled={ctrl.isAnswered}
              onSubmit={ctrl.handleTypingSubmit}
            />
          )}

          {step && step.options.length > 0 && (
            <View style={styles.quizWrapper}>
              {step.type === "surayt_to_nl" && (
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
                    serto={step.word.suraytSerto}
                    latin={
                      reps <= 1 || ctrl.latinHintRevealed
                        ? step.word.suraytLat
                        : undefined
                    }
                    forceMode={
                      reps <= 1 || ctrl.latinHintRevealed ? "dual" : "serto_only"
                    }
                    variant="2xl"
                    bold
                    align="center"
                  />

                  {reps === 2 && !ctrl.latinHintRevealed && (
                    <Pressable
                      onPress={() => ctrl.setLatinHintRevealed(true)}
                      style={[
                        styles.inlineAudioPill,
                        { backgroundColor: theme.surface },
                      ]}
                    >
                      <Eye size={14} color={theme.textSecondary} />
                      <Text
                        style={[
                          styles.audioSlowText,
                          { color: theme.textSecondary },
                        ]}
                      >
                        Uitspraak-hint
                      </Text>
                    </Pressable>
                  )}

                  <Pressable
                    onPress={() => ctrl.handlePlayAudio(1.0)}
                    style={[
                      styles.inlineAudioPill,
                      { backgroundColor: theme.primarySoft },
                    ]}
                  >
                    <Volume2 size={16} color={theme.primary} />
                    <Text
                      style={[styles.inlineAudioText, { color: theme.primary }]}
                    >
                      Opnieuw horen
                    </Text>
                  </Pressable>
                </View>
              )}

              {step.type === "serto_only_to_nl" && (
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
                    serto={
                      step.useUnvocalizedSerto &&
                      step.word.suraytSertoUnvocalized
                        ? step.word.suraytSertoUnvocalized
                        : step.word.suraytSerto
                    }
                    forceMode="serto_only"
                    variant="hero"
                    bold
                    align="center"
                  />
                </View>
              )}

              {(step.type === "audio_only" ||
                step.type === "dialogue_listen") && (
                <AudioPromptCard
                  onPlayNormal={() => ctrl.handlePlayAudio(1.0)}
                  onPlaySlow={() => ctrl.handlePlayAudio(0.75)}
                />
              )}

              <QuizOptionList
                options={step.options}
                isAnswered={ctrl.isAnswered}
                selectedOptionId={ctrl.selectedOptionId}
                onSelect={ctrl.handleSelectOption}
              />
            </View>
          )}
        </ScrollView>

        {(step?.type === "intro" || ctrl.isAnswered) && (
          <View
            style={[
              styles.bottomDock,
              { borderTopColor: theme.border, backgroundColor: theme.background },
            ]}
          >
            {step?.type === "intro" && (
              <Pressable
                onPress={ctrl.handleContinue}
                style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
              >
                <Text style={styles.primaryBtnText}>Begrepen</Text>
                <ArrowRight size={18} color="#FFFFFF" />
              </Pressable>
            )}

            {step && step.type !== "intro" && ctrl.isAnswered && (
              <QuizFeedbackDock
                isCorrect={Boolean(ctrl.isLastCorrect)}
                earnedXp={ctrl.lastEarnedXp}
                feedbackNote={ctrl.feedbackNote}
                word={step.word}
                dialogueSentence={
                  step.type === "dialogue_listen" ? step.sentence : undefined
                }
                onNext={ctrl.handleContinue}
              />
            )}
          </View>
        )}
      </Animated.View>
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
  emptyTitle: { fontFamily: "NotoSans-Bold", fontSize: 17, textAlign: "center" },
  container: { flex: 1, width: "100%", maxWidth: 640, alignSelf: "center" },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 12,
  },
  closeBtn: { padding: 4 },
  progressTrack: { flex: 1, height: 8, borderRadius: 999, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 999 },
  stageContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  stageContentTop: { justifyContent: "flex-start", paddingTop: 20 },
  promptLabel: {
    fontFamily: "NotoSans-Bold",
    fontSize: 13,
    textAlign: "center",
    marginBottom: 16,
  },
  quizWrapper: { flex: 1 },
  stimulusCard: {
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 22,
    paddingHorizontal: 18,
    alignItems: "center",
    marginBottom: 16,
  },
  inlineAudioPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    marginTop: 12,
  },
  inlineAudioText: { fontFamily: "NotoSans-Bold", fontSize: 13 },
  audioSlowText: { fontFamily: "NotoSans-Bold", fontSize: 13 },
  bottomDock: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    borderTopWidth: 1,
    minHeight: 74,
    justifyContent: "center",
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderRadius: 14,
  },
  primaryBtnText: { fontFamily: "NotoSans-Bold", color: "#FFFFFF", fontSize: 16 },
});
