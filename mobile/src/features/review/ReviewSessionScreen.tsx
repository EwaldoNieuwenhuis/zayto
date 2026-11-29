import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Eye, Volume2, VolumeX, X } from "lucide-react-native";
import { useSuryoyeTheme } from "../../theme/colors";
import { suraytAudio } from "../../engine/audio";
import { DualScriptText } from "../../components/typography/DualScriptText";
import { SertoTileBuilder } from "../../components/exercises/SertoTileBuilder";
import { PhoneticTypeInput } from "../../components/exercises/PhoneticTypeInput";
import { useKeyboardHeight } from "../../hooks/useKeyboardHeight";
import { AudioPromptCard } from "../quiz/components/AudioPromptCard";
import { QuizOptionList } from "../quiz/components/QuizOptionList";
import { QuizFeedbackDock } from "../quiz/components/QuizFeedbackDock";
import { ReviewSummaryView } from "./components/ReviewSummaryView";
import { ReviewSessionMode, useReviewSessionController } from "./hooks/useReviewSessionController";

export default function ReviewSessionScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string; silent?: string }>();

  const mode: ReviewSessionMode =
    params.mode === "struggle" ? "struggle" : params.mode === "early" ? "early" : "due";
  const silentMode = params.silent === "1";

  const ctrl = useReviewSessionController(mode, silentMode);
  const { keyboardHeightSv } = useKeyboardHeight();
  const keyboardLiftStyle = useAnimatedStyle(() => ({
    paddingBottom: keyboardHeightSv.value,
  }));

  if (ctrl.isCompleted) {
    return (
      <ReviewSummaryView
        mode={mode}
        cardCount={ctrl.initialCardCount}
        accuracy={ctrl.accuracy}
        sessionXp={ctrl.sessionXp}
        remainingDueCount={ctrl.remainingDueCount}
        onNextRound={ctrl.startNewRound}
        onFinish={() => router.back()}
      />
    );
  }

  const currentStep = ctrl.currentStep;
  if (!currentStep) {
    return (
      <SafeAreaView
        style={[styles.centerScreen, { backgroundColor: theme.background }]}
        edges={["top", "bottom"]}
      >
        <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
          Geen woorden klaar om te oefenen.
        </Text>
        <Pressable
          onPress={() => router.back()}
          style={[styles.backBtn, { backgroundColor: theme.olive }]}
        >
          <Text style={styles.backBtnText}>Terug</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const progressPct = Math.round(
    ((ctrl.currentIdx + (ctrl.isAnswered ? 1 : 0)) / Math.max(1, ctrl.steps.length)) * 100
  );
  const reps = currentStep.repetitions ?? 0;

  const getPromptLabel = () => {
    if (currentStep.isRetry) return "Nog een keer proberen";
    switch (currentStep.type) {
      case "audio_only":
        return "Luister goed en kies de vertaling";
      case "serto_only_to_nl":
        return currentStep.useUnvocalizedSerto
          ? "Lees ongevocaliseerd Serto (gevorderd)"
          : "Lees het Serto en kies de vertaling";
      case "serto_tile_build":
        return "Bouw het woord in Serto";
      case "nl_to_surayt_type":
        return "Typ het Surayt-woord (fonetisch)";
      default:
        return "Kies de juiste vertaling";
    }
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.background }]}
      edges={["top", "bottom"]}
    >
      <Animated.View style={[styles.outer, keyboardLiftStyle]}>
        <View style={styles.topBar}>
          <Pressable
            onPress={() => ctrl.confirmExit(() => router.back())}
            hitSlop={10}
            style={styles.closeBtn}
          >
            <X size={22} color={theme.textSecondary} />
          </Pressable>

          <View style={[styles.progressTrack, { backgroundColor: theme.surface }]}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${Math.max(5, progressPct)}%`,
                  backgroundColor: theme.olive,
                },
              ]}
            />
          </View>

          <View style={styles.topRightMeta}>
            {silentMode && <VolumeX size={14} color={theme.textMuted} />}
            <Text style={[styles.counter, { color: theme.textMuted }]}>
              {ctrl.currentIdx + 1}/{ctrl.steps.length}
            </Text>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.stageContent,
            currentStep.type === "nl_to_surayt_type" && styles.stageContentTop,
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={[styles.promptLabel, { color: theme.textSecondary }]}>
            {getPromptLabel()}
          </Text>

          {currentStep.type === "serto_tile_build" && (
            <SertoTileBuilder
              key={currentStep.stepKey}
              word={currentStep.word}
              disabled={ctrl.isAnswered}
              onSubmit={ctrl.handleTileSubmit}
            />
          )}

          {currentStep.type === "nl_to_surayt_type" && (
            <PhoneticTypeInput
              key={currentStep.stepKey}
              word={currentStep.word}
              disabled={ctrl.isAnswered}
              onSubmit={ctrl.handleTypingSubmit}
            />
          )}

          {currentStep.options.length > 0 && (
            <View>
              {currentStep.type === "surayt_to_nl" && (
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
                    serto={currentStep.word.suraytSerto}
                    latin={
                      reps <= 1 || ctrl.latinHintRevealed ? currentStep.word.suraytLat : undefined
                    }
                    forceMode={reps <= 1 || ctrl.latinHintRevealed ? "dual" : "serto_only"}
                    variant="2xl"
                    bold
                    align="center"
                  />
                  {reps === 2 && !ctrl.latinHintRevealed && (
                    <Pressable
                      onPress={() => ctrl.setLatinHintRevealed(true)}
                      style={[styles.pillBtn, { backgroundColor: theme.surface }]}
                    >
                      <Eye size={14} color={theme.textSecondary} />
                      <Text style={[styles.pillText, { color: theme.textSecondary }]}>
                        Uitspraak-hint
                      </Text>
                    </Pressable>
                  )}
                  {!silentMode && (
                    <Pressable
                      onPress={() =>
                        suraytAudio.playPronunciation(
                          currentStep.word.id,
                          currentStep.word.audioUrl,
                          1.0
                        )
                      }
                      style={[styles.pillBtn, { backgroundColor: theme.primarySoft }]}
                    >
                      <Volume2 size={15} color={theme.primary} />
                      <Text style={[styles.pillText, { color: theme.primary }]}>Opnieuw horen</Text>
                    </Pressable>
                  )}
                </View>
              )}

              {currentStep.type === "serto_only_to_nl" && (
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
                      currentStep.useUnvocalizedSerto && currentStep.word.suraytSertoUnvocalized
                        ? currentStep.word.suraytSertoUnvocalized
                        : currentStep.word.suraytSerto
                    }
                    forceMode="serto_only"
                    variant="hero"
                    bold
                    align="center"
                  />
                </View>
              )}

              {currentStep.type === "audio_only" && (
                <AudioPromptCard
                  onPlayNormal={() =>
                    suraytAudio.playPronunciation(
                      currentStep.word.id,
                      currentStep.word.audioUrl,
                      1.0
                    )
                  }
                  onPlaySlow={() =>
                    suraytAudio.playPronunciation(
                      currentStep.word.id,
                      currentStep.word.audioUrl,
                      0.75
                    )
                  }
                />
              )}

              <QuizOptionList
                options={currentStep.options}
                isAnswered={ctrl.isAnswered}
                selectedOptionId={ctrl.selectedOptionId}
                onSelect={ctrl.handleSelectOption}
              />
            </View>
          )}
        </ScrollView>

        {ctrl.isAnswered && (
          <View
            style={[
              styles.bottomDock,
              { borderTopColor: theme.border, backgroundColor: theme.background },
            ]}
          >
            <QuizFeedbackDock
              isCorrect={Boolean(ctrl.isLastCorrect)}
              earnedXp={ctrl.lastEarnedXp}
              feedbackNote={ctrl.feedbackNote}
              word={currentStep.word}
              prefixLabel="Juist: "
              onNext={ctrl.handleNext}
            />
          </View>
        )}
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  outer: { flex: 1, width: "100%", maxWidth: 640, alignSelf: "center" },
  centerScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  emptyTitle: { fontFamily: "NotoSans-Bold", fontSize: 17, textAlign: "center" },
  backBtn: {
    marginTop: 16,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
  },
  backBtnText: { fontFamily: "NotoSans-Bold", fontSize: 15, color: "#FFFFFF" },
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
  topRightMeta: { flexDirection: "row", alignItems: "center", gap: 5 },
  counter: { fontSize: 12, fontFamily: "NotoSans-Bold" },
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
  stimulusCard: {
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 22,
    paddingHorizontal: 18,
    alignItems: "center",
    marginBottom: 16,
  },
  pillBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    marginTop: 12,
  },
  pillText: { fontFamily: "NotoSans-Bold", fontSize: 12 },
  bottomDock: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    borderTopWidth: 1,
    minHeight: 74,
    justifyContent: "center",
  },
});
