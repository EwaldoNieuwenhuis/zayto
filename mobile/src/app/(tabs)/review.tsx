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
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  RotateCcw,
  Turtle,
  Volume2,
  XCircle,
} from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../theme/colors";
import { containsSyriacScript, padSertoText } from "../../theme/typography";
import {
  DueReviewCard,
  getDueReviewQueue,
  getReviewDistractorPool,
  getStruggleWords,
} from "../../db/queries/analytics";
import {
  buildReviewStepForCard,
  LessonOption,
  LessonStep,
} from "../../engine/lessonSession";
import {
  cleanSertoDisplay,
  PhoneticTypingResult,
} from "../../engine/suraytLinguistics";
import { suraytAudio } from "../../engine/audio";
import { recordExerciseAttempt } from "../../engine/tracker";
import { DualScriptText } from "../../components/typography/DualScriptText";
import { SertoTileBuilder } from "../../components/exercises/SertoTileBuilder";
import { PhoneticTypeInput } from "../../components/exercises/PhoneticTypeInput";
import { useKeyboardHeight } from "../../hooks/useKeyboardHeight";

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
    const pool = getReviewDistractorPool(120);
    let queue: DueReviewCard[] = [];

    if (isStruggleMode) {
      const struggleList = getStruggleWords(15);
      queue = struggleList.map((item) => ({
        word: {
          id: item.id,
          lessonId: "1",
          suraytLat: item.suraytLat,
          suraytLatSearch: item.suraytLat,
          suraytSerto: item.suraytSerto,
          suraytSertoUnvocalized: item.suraytSerto,
          rootRadicals: item.rootRadicals,
          partOfSpeech: "noun",
          gender: null,
          pluralLat: null,
          pluralSerto: null,
          translationNl: item.translationNl,
          translationEn: "",
          translationDe: "",
          audioUrl: item.audioUrl,
          audioLocal: null,
          cefrLevel: "A1",
          category: "Focus",
        },
        status: "learning",
        easinessFactor: 2.5,
        intervalDays: 1,
        repetitions: 1,
        lapses: item.lapses,
        avgResponseMs: item.avgResponseMs,
        passedPillars: [],
      }));
    } else {
      queue = getDueReviewQueue(15);
    }

    const built = queue.map((card, i) => buildReviewStepForCard(card, pool, i + 1));
    setSteps(built);
    setCurrentIdx(0);
    setSelectedOptionId(null);
    setIsAnswered(false);
    setIsLastCorrect(null);
    setFeedbackNote(null);
    setLastEarnedXp(0);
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
    if (currentStep.type === "audio_only" || currentStep.type === "surayt_to_nl") {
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
      setLastEarnedXp(isCorrect ? 10 : 2);
    }
  };

  const handleSelectOption = async (opt: LessonOption) => {
    if (isAnswered) return;
    setSelectedOptionId(opt.id);
    await finalizeAnswer(opt.isCorrect);
  };

  const handleTileSubmit = async (isCorrect: boolean) => {
    if (isAnswered) return;
    await finalizeAnswer(isCorrect);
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
      setCurrentIdx((prev) => prev + 1);
      setSelectedOptionId(null);
      setIsAnswered(false);
      setIsLastCorrect(null);
      setFeedbackNote(null);
      setLastEarnedXp(0);
    } else {
      loadQueue();
    }
  };

  const getPromptLabel = () => {
    if (!currentStep) return "";
    switch (currentStep.type) {
      case "surayt_to_nl":
        return "Kies de juiste vertaling";
      case "serto_only_to_nl":
        return currentStep.useUnvocalizedSerto
          ? "Lees Serto (zonder klinkers)"
          : "Lees het Serto en kies de vertaling";
      case "audio_only":
        return "Luister goed en kies de vertaling";
      case "serto_tile_build":
        return "Bouw het woord in Serto";
      case "nl_to_surayt_type":
        return "Typ het Surayt-woord (fonetisch)";
      default:
        return "Oefenen";
    }
  };

  const reps = currentStep?.repetitions ?? 0;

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
              <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
                Geen woorden meer voor vandaag. Start een nieuwe ronde op het Leerpad!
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
                  onSubmit={handleTileSubmit}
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
                        { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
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
                          style={[styles.pillBtn, { backgroundColor: theme.surface }]}
                        >
                          <Eye size={14} color={theme.textSecondary} />
                          <Text style={[styles.pillText, { color: theme.textSecondary }]}>
                            Uitspraak-hint
                          </Text>
                        </Pressable>
                      )}

                      <Pressable
                        onPress={() =>
                          suraytAudio.playPronunciation(
                            currentStep.word.id,
                            currentStep.word.audioUrl
                          )
                        }
                        style={[styles.pillBtn, { backgroundColor: theme.primarySoft }]}
                      >
                        <Volume2 size={15} color={theme.primary} />
                        <Text style={[styles.pillText, { color: theme.primary }]}>
                          Beluister
                        </Text>
                      </Pressable>
                    </View>
                  )}

                  {currentStep.type === "serto_only_to_nl" && (
                    <View
                      style={[
                        styles.stimulusCard,
                        { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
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
                    <View
                      style={[
                        styles.stimulusCard,
                        { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                      ]}
                    >
                      <Pressable
                        onPress={() =>
                          suraytAudio.playPronunciation(
                            currentStep.word.id,
                            currentStep.word.audioUrl,
                            1.0
                          )
                        }
                        style={[styles.bigListenBtn, { backgroundColor: theme.primary }]}
                      >
                        <Volume2 size={32} color="#FFFFFF" />
                      </Pressable>

                      <Pressable
                        onPress={() =>
                          suraytAudio.playPronunciation(
                            currentStep.word.id,
                            currentStep.word.audioUrl,
                            0.75
                          )
                        }
                        style={[
                          styles.pillBtn,
                          { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1 },
                        ]}
                      >
                        <Turtle size={14} color={theme.textSecondary} />
                        <Text style={[styles.pillText, { color: theme.textSecondary }]}>
                          0.75x
                        </Text>
                      </Pressable>
                    </View>
                  )}

                  <View style={styles.optionsList}>
                    {currentStep.options.map((opt) => {
                      const isSelected = selectedOptionId === opt.id;
                      let bg: string = theme.surfaceElevated;
                      let border: string = theme.border;
                      let textColor: string = theme.textPrimary;

                      if (isAnswered) {
                        if (opt.isCorrect) {
                          bg = theme.oliveSoft;
                          border = theme.olive;
                          textColor = theme.olive;
                        } else if (isSelected && !opt.isCorrect) {
                          bg = theme.primarySoft;
                          border = theme.error;
                          textColor = theme.error;
                        }
                      }

                      return (
                        <Pressable
                          key={opt.id}
                          disabled={isAnswered}
                          onPress={() => handleSelectOption(opt)}
                          style={[
                            styles.optionBtn,
                            {
                              backgroundColor: bg,
                              borderColor: border,
                              borderWidth:
                                isAnswered && (opt.isCorrect || isSelected) ? 2 : 1.2,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              containsSyriacScript(opt.labelPrimary)
                                ? styles.optionTextSerto
                                : styles.optionText,
                              { color: textColor },
                            ]}
                          >
                            {containsSyriacScript(opt.labelPrimary)
                              ? padSertoText(cleanSertoDisplay(opt.labelPrimary))
                              : opt.labelPrimary}
                          </Text>
                          {isAnswered && opt.isCorrect && (
                            <CheckCircle2 size={20} color={theme.olive} />
                          )}
                          {isAnswered && isSelected && !opt.isCorrect && (
                            <XCircle size={20} color={theme.error} />
                          )}
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}

              {isAnswered && (
                <View style={styles.feedbackBlock}>
                  <View style={styles.feedbackRow}>
                    {isLastCorrect ? (
                      <CheckCircle2 size={18} color={theme.olive} />
                    ) : (
                      <RotateCcw size={18} color={theme.error} />
                    )}
                    <Text
                      style={[
                        styles.feedbackText,
                        { color: isLastCorrect ? theme.olive : theme.error },
                      ]}
                    >
                      {isLastCorrect ? (
                        feedbackNote ?? `Goed! +${lastEarnedXp} XP`
                      ) : (
                        <>
                          {"Juist: "}
                          <Text style={styles.feedbackSerto}>
                            {padSertoText(
                              cleanSertoDisplay(currentStep.word.suraytSerto)
                            )}
                          </Text>
                          {` · ${currentStep.word.suraytLat} (${currentStep.word.translationNl})`}
                        </>
                      )}
                    </Text>
                  </View>

                  <Pressable
                    onPress={handleNext}
                    style={[
                      styles.nextBtn,
                      { backgroundColor: isLastCorrect ? theme.olive : theme.primary },
                    ]}
                  >
                    <Text style={styles.nextBtnText}>Volgende</Text>
                    <ArrowRight size={17} color="#FFFFFF" />
                  </Pressable>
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
    padding: 16,
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  screenTitle: { fontSize: 24, fontFamily: "NotoSans-Bold" },
  counter: { fontSize: 13, fontFamily: "NotoSans-Bold" },
  promptLabel: {
    fontSize: 13,
    fontFamily: "NotoSans-Bold",
    textAlign: "center",
    marginBottom: 14,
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
  bigListenBtn: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },
  optionsList: { gap: 10 },
  optionBtn: {
    minHeight: 54,
    borderRadius: 15,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  optionText: { fontFamily: "NotoSans-Bold", fontSize: 16, flex: 1, paddingRight: 8 },
  optionTextSerto: {
    fontFamily: "NotoSansSyriacWestern-Regular",
    fontSize: 24,
    lineHeight: 38,
    writingDirection: "rtl",
    includeFontPadding: true,
    paddingHorizontal: 6,
    flex: 1,
  },
  feedbackBlock: { marginTop: 18 },
  feedbackRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  feedbackText: { fontFamily: "NotoSans-Bold", fontSize: 14, flex: 1 },
  feedbackSerto: {
    fontFamily: "NotoSansSyriacWestern-Regular",
    fontSize: 22,
    writingDirection: "rtl",
  },
  nextBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
  },
  nextBtnText: { fontFamily: "NotoSans-Bold", fontSize: 15, color: "#FFFFFF" },
});
