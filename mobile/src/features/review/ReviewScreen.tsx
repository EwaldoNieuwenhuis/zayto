import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { Check, Eye, Volume2 } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../theme/colors";
import {
  analyticsRepository,
  DueReviewCard,
  wordRepository,
} from "../../core/db/repositories";
import { LessonStep } from "../../engine/lessonSession";
import { PhoneticTypingResult } from "../../engine/suraytLinguistics";
import { suraytAudio } from "../../engine/audio";
import { recordExerciseAttempt } from "../../engine/tracker";
import { DualScriptText } from "../../components/typography/DualScriptText";
import { SertoTileBuilder } from "../../components/exercises/SertoTileBuilder";
import { PhoneticTypeInput } from "../../components/exercises/PhoneticTypeInput";
import { useKeyboardHeight } from "../../hooks/useKeyboardHeight";
import { ReviewQuizSession } from "../quiz/sessions/BaseQuizSession";
import { AudioPromptCard } from "../quiz/components/AudioPromptCard";
import {
  QuizOptionItem,
  QuizOptionList,
} from "../quiz/components/QuizOptionList";
import { QuizFeedbackDock } from "../quiz/components/QuizFeedbackDock";

export default function ReviewScreen() {
  const theme = useSuryoyeTheme();
  const params = useLocalSearchParams<{ mode?: string }>();
  const isStruggleMode = params.mode === "struggle";

  const { keyboardHeightSv } = useKeyboardHeight();
  const keyboardLiftStyle = useAnimatedStyle(() => ({
    paddingBottom: keyboardHeightSv.value,
  }));

  const [steps, setSteps] = useState<LessonStep[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [isLastCorrect, setIsLastCorrect] = useState<boolean | null>(null);
  const [feedbackNote, setFeedbackNote] = useState<string | null>(null);
  const [lastEarnedXp, setLastEarnedXp] = useState(0);
  const [latinHintRevealed, setLatinHintRevealed] = useState(false);

  const stepStartRef = useRef<number>(Date.now());

  const loadQueue = useCallback(() => {
    const pool = wordRepository.getDistractorPool(80);
    let cards: DueReviewCard[] = [];

    if (isStruggleMode) {
      const struggles = analyticsRepository.getStruggleWords(15);
      cards = struggles.map((item) => ({
        word: {
          id: item.id,
          lessonId: null,
          suraytLat: item.suraytLat,
          suraytLatSearch: item.suraytLat.toLowerCase(),
          suraytSerto: item.suraytSerto,
          suraytSertoUnvocalized: item.suraytSerto,
          rootRadicals: item.rootRadicals,
          partOfSpeech: "word",
          gender: null,
          pluralLat: null,
          pluralSerto: null,
          translationNl: item.translationNl,
          translationEn: "",
          translationDe: "",
          audioUrl: item.audioUrl,
          audioLocal: null,
          cefrLevel: "A1",
          category: "struggle",
        },
        status: "learning",
        easinessFactor: 2.0,
        intervalDays: 0,
        repetitions: 1,
        lapses: item.lapses,
        avgResponseMs: item.avgResponseMs,
        passedPillars: [],
      }));
    } else {
      cards = analyticsRepository.getDueReviewQueue(25);
    }

    const session = new ReviewQuizSession(cards, pool);
    setSteps(session.getSteps());
    setCurrentIdx(0);
    setSelectedOptionId(null);
    setIsAnswered(false);
    setIsLastCorrect(null);
    setFeedbackNote(null);
    setLastEarnedXp(0);
    setLatinHintRevealed(false);
    stepStartRef.current = Date.now();
  }, [isStruggleMode]);

  useFocusEffect(
    useCallback(() => {
      loadQueue();
    }, [loadQueue])
  );

  const currentStep = steps[currentIdx] ?? null;

  useEffect(() => {
    if (!currentStep) return;
    stepStartRef.current = Date.now();
    setLatinHintRevealed(false);
    if (
      currentStep.type === "audio_only" ||
      currentStep.type === "surayt_to_nl"
    ) {
      suraytAudio.playPronunciation(
        currentStep.word.id,
        currentStep.word.audioUrl,
        1.0
      );
    }
  }, [currentStep?.stepKey]);

  const finalizeAnswer = async (
    isCorrect: boolean,
    customNote?: string | null
  ) => {
    if (!currentStep) return;
    const responseTimeMs = Math.max(300, Date.now() - stepStartRef.current);
    setIsAnswered(true);
    setIsLastCorrect(isCorrect);
    setFeedbackNote(customNote ?? null);

    if (isCorrect) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }

    suraytAudio.playPronunciation(
      currentStep.word.id,
      currentStep.word.audioUrl,
      1.0
    );

    try {
      const res = await recordExerciseAttempt({
        itemId: currentStep.word.id,
        skillPillar: currentStep.skillPillar,
        isCorrect,
        responseTimeMs,
        immediateLevelUpModal: true,
      });
      setLastEarnedXp(res.xpEarned);
    } catch {
      setLastEarnedXp(0);
    }
  };

  const handleSelectOption = async (opt: QuizOptionItem) => {
    if (isAnswered) return;
    setSelectedOptionId(opt.id);
    await finalizeAnswer(opt.isCorrect);
  };

  const handleTypingSubmit = async (res: PhoneticTypingResult) => {
    if (isAnswered) return;
    const note =
      res.verdict === "almost"
        ? `Bijna exact! Officiële spelling: ${res.expectedDisplay}`
        : null;
    await finalizeAnswer(res.isCorrect, note);
  };

  const handleNext = () => {
    Haptics.selectionAsync();
    if (currentIdx + 1 < steps.length) {
      setCurrentIdx((n) => n + 1);
      setSelectedOptionId(null);
      setIsAnswered(false);
      setIsLastCorrect(null);
      setFeedbackNote(null);
      setLastEarnedXp(0);
    } else {
      loadQueue();
    }
  };

  const reps = currentStep?.repetitions ?? 0;

  const getPromptLabel = () => {
    if (!currentStep) return "";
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
      edges={["top"]}
    >
      <Animated.View style={[styles.outer, keyboardLiftStyle]}>
        <ScrollView
          contentContainerStyle={styles.container}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.headerRow}>
            <Text style={[styles.screenTitle, { color: theme.textPrimary }]}>
              {isStruggleMode ? "Moeilijke woorden" : "Oefenen"}
            </Text>
            {steps.length > 0 && (
              <Text style={[styles.counter, { color: theme.textMuted }]}>
                {currentIdx + 1} / {steps.length}
              </Text>
            )}
          </View>

          {steps.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Check size={44} color={theme.olive} />
              <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
                Alles bijgewerkt!
              </Text>
              <Text
                style={[styles.emptySubtitle, { color: theme.textSecondary }]}
              >
                Geen woorden meer voor vandaag. Start een nieuwe ronde op het
                Leerpad!
              </Text>
            </View>
          ) : currentStep ? (
            <View>
              <Text style={[styles.promptLabel, { color: theme.textSecondary }]}>
                {getPromptLabel()}
              </Text>

              {currentStep.type === "serto_tile_build" && (
                <SertoTileBuilder
                  word={currentStep.word}
                  disabled={isAnswered}
                  onSubmit={(ok) => !isAnswered && finalizeAnswer(ok)}
                />
              )}

              {currentStep.type === "nl_to_surayt_type" && (
                <PhoneticTypeInput
                  word={currentStep.word}
                  disabled={isAnswered}
                  onSubmit={handleTypingSubmit}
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
                          reps <= 1 || latinHintRevealed
                            ? currentStep.word.suraytLat
                            : undefined
                        }
                        forceMode={
                          reps <= 1 || latinHintRevealed ? "dual" : "serto_only"
                        }
                        variant="2xl"
                        bold
                        align="center"
                      />
                      {reps === 2 && !latinHintRevealed && (
                        <Pressable
                          onPress={() => setLatinHintRevealed(true)}
                          style={[
                            styles.pillBtn,
                            { backgroundColor: theme.surface },
                          ]}
                        >
                          <Eye size={14} color={theme.textSecondary} />
                          <Text
                            style={[
                              styles.pillText,
                              { color: theme.textSecondary },
                            ]}
                          >
                            Uitspraak-hint
                          </Text>
                        </Pressable>
                      )}
                      <Pressable
                        onPress={() =>
                          suraytAudio.playPronunciation(
                            currentStep.word.id,
                            currentStep.word.audioUrl,
                            1.0
                          )
                        }
                        style={[
                          styles.pillBtn,
                          { backgroundColor: theme.primarySoft },
                        ]}
                      >
                        <Volume2 size={15} color={theme.primary} />
                        <Text
                          style={[styles.pillText, { color: theme.primary }]}
                        >
                          Opnieuw horen
                        </Text>
                      </Pressable>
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
                          currentStep.useUnvocalizedSerto &&
                          currentStep.word.suraytSertoUnvocalized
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
                    isAnswered={isAnswered}
                    selectedOptionId={selectedOptionId}
                    onSelect={handleSelectOption}
                  />
                </View>
              )}

              {isAnswered && (
                <View style={styles.feedbackBlock}>
                  <QuizFeedbackDock
                    isCorrect={Boolean(isLastCorrect)}
                    earnedXp={lastEarnedXp}
                    feedbackNote={feedbackNote}
                    word={currentStep.word}
                    prefixLabel="Juist: "
                    onNext={handleNext}
                  />
                </View>
              )}
            </View>
          ) : null}
        </ScrollView>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  outer: { flex: 1 },
  container: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 32,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 18,
  },
  screenTitle: { fontSize: 24, fontFamily: "NotoSans-Bold" },
  counter: { fontSize: 13, fontFamily: "NotoSans-Bold" },
  promptLabel: {
    fontFamily: "NotoSans-Bold",
    fontSize: 13,
    textAlign: "center",
    marginBottom: 16,
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    marginTop: 80,
    paddingHorizontal: 24,
  },
  emptyTitle: { fontSize: 20, fontFamily: "NotoSans-Bold", marginTop: 14 },
  emptySubtitle: {
    fontSize: 14,
    fontFamily: "NotoSans-Regular",
    textAlign: "center",
    marginTop: 8,
    lineHeight: 20,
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
  feedbackBlock: { marginTop: 18 },
});
