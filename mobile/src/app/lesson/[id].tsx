import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  Turtle,
  Volume2,
  X,
  XCircle,
} from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../theme/colors";
import { getLessonRoundData, LessonRoundData } from "../../db/queries/lessons";
import {
  buildLessonSteps,
  buildOptionsForWord,
  LessonOption,
  LessonStep,
} from "../../engine/lessonSession";
import { suraytAudio } from "../../engine/audio";
import { recordExerciseAttempt, recordLessonCompletion } from "../../engine/tracker";
import { DualScriptText } from "../../components/typography/DualScriptText";

export default function InteractiveLessonScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [roundData, setRoundData] = useState<LessonRoundData | null>(null);
  const [steps, setSteps] = useState<LessonStep[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [loading, setLoading] = useState(true);

  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [isLastCorrect, setIsLastCorrect] = useState<boolean | null>(null);
  const [lastEarnedXp, setLastEarnedXp] = useState(0);

  // Sessie-statistieken voor eindscherm
  const [totalQuizAttempts, setTotalQuizAttempts] = useState(0);
  const [correctQuizAttempts, setCorrectQuizAttempts] = useState(0);
  const [sessionXp, setSessionXp] = useState(0);
  const [isCompleted, setIsCompleted] = useState(false);

  const stepStartRef = useRef<number>(Date.now());

  const loadRound = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    const data = await getLessonRoundData(id, 4);
    if (data && data.batchWords.length > 0) {
      const builtSteps = buildLessonSteps(data.batchWords, data.distractorPool);
      setRoundData(data);
      setSteps(builtSteps);
      setCurrentIdx(0);
      setSelectedOptionId(null);
      setIsAnswered(false);
      setIsLastCorrect(null);
      setLastEarnedXp(0);
      setTotalQuizAttempts(0);
      setCorrectQuizAttempts(0);
      setSessionXp(0);
      setIsCompleted(false);
      stepStartRef.current = Date.now();
    } else {
      setRoundData(data);
      setSteps([]);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    loadRound();
  }, [loadRound]);

  const currentStep = steps[currentIdx] ?? null;

  // Auto-play audio bij intro, surayt_to_nl en audio_only
  useEffect(() => {
    if (!currentStep || isCompleted) return;
    stepStartRef.current = Date.now();
    if (
      currentStep.type === "intro" ||
      currentStep.type === "surayt_to_nl" ||
      currentStep.type === "audio_only"
    ) {
      suraytAudio.playPronunciation(
        currentStep.word.id,
        currentStep.word.audioUrl,
        1.0
      );
    }
  }, [currentStep?.stepKey, isCompleted]);

  const handlePlayAudio = (playbackRate = 1.0) => {
    if (!currentStep) return;
    suraytAudio.playPronunciation(
      currentStep.word.id,
      currentStep.word.audioUrl,
      playbackRate
    );
  };

  const handleSelectOption = async (option: LessonOption) => {
    if (!currentStep || isAnswered || !roundData) return;

    const responseTimeMs = Math.max(300, Date.now() - stepStartRef.current);
    const isCorrect = option.isCorrect;

    setSelectedOptionId(option.id);
    setIsAnswered(true);
    setIsLastCorrect(isCorrect);
    setTotalQuizAttempts((n) => n + 1);
    if (isCorrect) {
      setCorrectQuizAttempts((n) => n + 1);
    }

    // Directe haptische feedback
    if (isCorrect) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }

    // Speel uitspraak van het juiste woord direct nog 1x af ter versterking
    suraytAudio.playPronunciation(
      currentStep.word.id,
      currentStep.word.audioUrl,
      1.0
    );

    // Registreer direct in SRS-engine (srs_cards + srs_review_logs + daily_activity + XP)
    try {
      const result = await recordExerciseAttempt({
        itemId: currentStep.word.id,
        skillPillar: currentStep.skillPillar,
        isCorrect,
        responseTimeMs,
      });
      setLastEarnedXp(result.xpEarned);
      setSessionXp((prev) => prev + result.xpEarned);
    } catch (err) {
      console.warn("Kon SRS poging niet opslaan:", err);
      setLastEarnedXp(isCorrect ? 10 : 2);
    }

    // Fout beantwoord? Plan dit woord achteraan de sessie opnieuw in
    if (!isCorrect) {
      const optMode = currentStep.type === "nl_to_surayt" ? "surayt" : "nl";
      const retryStep: LessonStep = {
        ...currentStep,
        stepKey: `${currentStep.stepKey}_retry_${Date.now()}`,
        options: buildOptionsForWord(
          currentStep.word,
          roundData.distractorPool,
          optMode
        ),
        isRetry: true,
      };
      setSteps((prev) => [...prev, retryStep]);
    }
  };

  const handleContinue = async () => {
    Haptics.selectionAsync();
    if (currentIdx + 1 < steps.length) {
      setCurrentIdx((prev) => prev + 1);
      setSelectedOptionId(null);
      setIsAnswered(false);
      setIsLastCorrect(null);
      setLastEarnedXp(0);
    } else {
      // Ronde voltooid!
      setIsCompleted(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      try {
        await recordLessonCompletion(25);
        setSessionXp((prev) => prev + 25);
      } catch (err) {
        console.warn("Kon les-voltooiing niet opslaan:", err);
      }
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.centerScreen, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </SafeAreaView>
    );
  }

  if (!roundData || steps.length === 0) {
    return (
      <SafeAreaView style={[styles.centerScreen, { backgroundColor: theme.background }]}>
        <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
          Geen woorden gevonden voor deze les.
        </Text>
        <Pressable
          onPress={() => router.back()}
          style={[styles.primaryBtn, { backgroundColor: theme.primary, marginTop: 16 }]}
        >
          <Text style={styles.primaryBtnText}>Terug</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  // Eindscherm van de 4-woorden micro-ronde
  if (isCompleted) {
    const accuracy =
      totalQuizAttempts > 0
        ? Math.round((correctQuizAttempts / totalQuizAttempts) * 100)
        : 100;

    return (
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: theme.background }]}
        edges={["top", "bottom"]}
      >
        <View style={styles.completeWrapper}>
          <View style={[styles.completeBadge, { backgroundColor: theme.oliveSoft }]}>
            <Sparkles size={38} color={theme.olive} />
          </View>

          <Text style={[styles.completeTitle, { color: theme.textPrimary }]}>
            Ronde voltooid!
          </Text>
          <Text style={[styles.completeSub, { color: theme.textSecondary }]}>
            {roundData.lesson.titleNl} · Ronde {roundData.roundNumber} van {roundData.totalRounds}
          </Text>

          <View style={styles.summaryRow}>
            <View
              style={[
                styles.summaryBox,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.summaryNum, { color: theme.olive }]}>
                {roundData.batchWords.length}
              </Text>
              <Text style={[styles.summaryLbl, { color: theme.textSecondary }]}>
                Woorden
              </Text>
            </View>

            <View
              style={[
                styles.summaryBox,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.summaryNum, { color: theme.primary }]}>
                {accuracy}%
              </Text>
              <Text style={[styles.summaryLbl, { color: theme.textSecondary }]}>
                Goed
              </Text>
            </View>

            <View
              style={[
                styles.summaryBox,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.summaryNum, { color: theme.saffron }]}>
                +{sessionXp}
              </Text>
              <Text style={[styles.summaryLbl, { color: theme.textSecondary }]}>
                XP
              </Text>
            </View>
          </View>

          <View style={styles.completeActions}>
            <Pressable
              onPress={loadRound}
              style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
            >
              <Text style={styles.primaryBtnText}>Volgende ronde</Text>
              <ArrowRight size={18} color="#FFFFFF" />
            </Pressable>

            <Pressable
              onPress={() => router.back()}
              style={[
                styles.secondaryBtn,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.secondaryBtnText, { color: theme.textPrimary }]}>
                Terug naar Start
              </Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const progressPct = Math.round(((currentIdx + (isAnswered ? 1 : 0)) / steps.length) * 100);

  const getPromptLabel = () => {
    if (!currentStep) return "";
    if (currentStep.isRetry) return "Nog een keer proberen";
    switch (currentStep.type) {
      case "intro":
        return "Nieuw woord · Luister en onthoud";
      case "surayt_to_nl":
        return "Kies de juiste vertaling";
      case "nl_to_surayt":
        return "Welk Surayt-woord is dit?";
      case "audio_only":
        return "Luister en kies de vertaling";
    }
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.background }]}
      edges={["top", "bottom"]}
    >
      <View style={styles.container}>
        {/* 1. Topbar: Sluiten + Voortgangsbalk + Ronde */}
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={10}
            style={styles.closeBtn}
          >
            <X size={22} color={theme.textSecondary} />
          </Pressable>

          <View style={[styles.progressTrack, { backgroundColor: theme.surface }]}>
            <View
              style={[
                styles.progressFill,
                { width: `${Math.max(4, progressPct)}%`, backgroundColor: theme.primary },
              ]}
            />
          </View>

          <Text style={[styles.roundMeta, { color: theme.textMuted }]}>
            {roundData.roundNumber}/{roundData.totalRounds}
          </Text>
        </View>

        {/* 2. Hoofdinhoud van de huidige stap */}
        <ScrollView
          contentContainerStyle={styles.stageContent}
          showsVerticalScrollIndicator={false}
        >
          <Text style={[styles.promptLabel, { color: theme.textSecondary }]}>
            {getPromptLabel()}
          </Text>

          {currentStep?.type === "intro" && (
            <View
              style={[
                styles.introCard,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <DualScriptText
                serto={currentStep.word.suraytSerto}
                latin={currentStep.word.suraytLat}
                variant="hero"
                bold
                align="center"
              />

              <View style={[styles.divider, { backgroundColor: theme.border }]} />

              <Text style={[styles.introTranslation, { color: theme.textPrimary }]}>
                {currentStep.word.translationNl}
              </Text>

              {currentStep.word.pluralLat && (
                <Text style={[styles.pluralHint, { color: theme.textMuted }]}>
                  Meervoud: {currentStep.word.pluralLat}
                </Text>
              )}

              <View style={styles.audioControlsRow}>
                <Pressable
                  onPress={() => handlePlayAudio(1.0)}
                  style={({ pressed }) => [
                    styles.audioPrimaryBtn,
                    { backgroundColor: theme.primary, opacity: pressed ? 0.88 : 1 },
                  ]}
                >
                  <Volume2 size={22} color="#FFFFFF" />
                  <Text style={styles.audioPrimaryText}>Beluister</Text>
                </Pressable>

                <Pressable
                  onPress={() => handlePlayAudio(0.75)}
                  style={({ pressed }) => [
                    styles.audioSlowBtn,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Turtle size={18} color={theme.textSecondary} />
                  <Text style={[styles.audioSlowText, { color: theme.textSecondary }]}>
                    0.75x
                  </Text>
                </Pressable>
              </View>
            </View>
          )}

          {currentStep && currentStep.type !== "intro" && (
            <View style={styles.quizWrapper}>
              {/* Stimulus-gebied */}
              {currentStep.type === "surayt_to_nl" && (
                <View
                  style={[
                    styles.stimulusCard,
                    { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                  ]}
                >
                  <DualScriptText
                    serto={currentStep.word.suraytSerto}
                    latin={currentStep.word.suraytLat}
                    variant="2xl"
                    bold
                    align="center"
                  />
                  <Pressable
                    onPress={() => handlePlayAudio(1.0)}
                    style={[styles.inlineAudioPill, { backgroundColor: theme.primarySoft }]}
                  >
                    <Volume2 size={16} color={theme.primary} />
                    <Text style={[styles.inlineAudioText, { color: theme.primary }]}>
                      Opnieuw horen
                    </Text>
                  </Pressable>
                </View>
              )}

              {currentStep.type === "nl_to_surayt" && (
                <View
                  style={[
                    styles.stimulusCard,
                    { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.nlPromptText, { color: theme.textPrimary }]}>
                    {currentStep.word.translationNl}
                  </Text>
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
                    onPress={() => handlePlayAudio(1.0)}
                    style={({ pressed }) => [
                      styles.bigListenBtn,
                      {
                        backgroundColor: theme.primary,
                        transform: [{ scale: pressed ? 0.95 : 1 }],
                      },
                    ]}
                  >
                    <Volume2 size={36} color="#FFFFFF" />
                  </Pressable>

                  <Pressable
                    onPress={() => handlePlayAudio(0.75)}
                    style={[
                      styles.slowPillSmall,
                      { backgroundColor: theme.surface, borderColor: theme.border },
                    ]}
                  >
                    <Turtle size={15} color={theme.textSecondary} />
                    <Text style={[styles.audioSlowText, { color: theme.textSecondary }]}>
                      Langzaam (0.75x)
                    </Text>
                  </Pressable>
                </View>
              )}

              {/* 4 Keuze-opties */}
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
                      style={({ pressed }) => [
                        styles.optionBtn,
                        {
                          backgroundColor: bg,
                          borderColor: border,
                          borderWidth: isAnswered && (opt.isCorrect || isSelected) ? 2 : 1.2,
                          opacity: !isAnswered && pressed ? 0.88 : 1,
                        },
                      ]}
                    >
                      {currentStep.type === "nl_to_surayt" ? (
                        <DualScriptText
                          serto={opt.labelPrimary}
                          latin={opt.labelSecondary}
                          variant="lg"
                          bold
                          color={textColor}
                          align="left"
                        />
                      ) : (
                        <Text style={[styles.optionText, { color: textColor }]}>
                          {opt.labelPrimary}
                        </Text>
                      )}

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
        </ScrollView>

        {/* 3. Onderste Actiebalk: Eén primaire actie per stap */}
        <View style={[styles.bottomDock, { borderTopColor: theme.border, backgroundColor: theme.background }]}>
          {currentStep?.type === "intro" && (
            <Pressable
              onPress={handleContinue}
              style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
            >
              <Text style={styles.primaryBtnText}>Begrepen</Text>
              <ArrowRight size={18} color="#FFFFFF" />
            </Pressable>
          )}

          {currentStep && currentStep.type !== "intro" && isAnswered && (
            <View>
              <View style={styles.feedbackRow}>
                <View style={styles.feedbackTitleWrap}>
                  {isLastCorrect ? (
                    <CheckCircle2 size={18} color={theme.olive} />
                  ) : (
                    <RotateCcw size={18} color={theme.error} />
                  )}
                  <Text
                    style={[
                      styles.feedbackTitle,
                      { color: isLastCorrect ? theme.olive : theme.error },
                    ]}
                  >
                    {isLastCorrect
                      ? `Goed! +${lastEarnedXp} XP`
                      : `Juiste antwoord: ${currentStep.word.suraytLat} (${currentStep.word.translationNl})`}
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={handleContinue}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: isLastCorrect ? theme.olive : theme.primary },
                ]}
              >
                <Text style={styles.primaryBtnText}>Volgende</Text>
                <ArrowRight size={18} color="#FFFFFF" />
              </Pressable>
            </View>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  centerScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  container: {
    flex: 1,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 12,
  },
  closeBtn: {
    padding: 4,
  },
  progressTrack: {
    flex: 1,
    height: 8,
    borderRadius: 999,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
  },
  roundMeta: {
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
  },
  stageContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 20,
  },
  promptLabel: {
    fontFamily: "NotoSans-Bold",
    fontSize: 13,
    textAlign: "center",
    marginBottom: 16,
  },

  /* Intro Card */
  introCard: {
    borderRadius: 22,
    borderWidth: 1,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: "center",
  },
  divider: {
    width: "60%",
    height: 1,
    marginVertical: 18,
  },
  introTranslation: {
    fontFamily: "NotoSans-Bold",
    fontSize: 22,
    textAlign: "center",
  },
  pluralHint: {
    fontFamily: "NotoSans-Regular",
    fontSize: 13,
    marginTop: 6,
  },
  audioControlsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 24,
  },
  audioPrimaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 999,
  },
  audioPrimaryText: {
    fontFamily: "NotoSans-Bold",
    color: "#FFFFFF",
    fontSize: 15,
  },
  audioSlowBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  audioSlowText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 13,
  },

  /* Quiz Stage */
  quizWrapper: {
    flex: 1,
  },
  stimulusCard: {
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 24,
    paddingHorizontal: 18,
    alignItems: "center",
    marginBottom: 18,
  },
  inlineAudioPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    marginTop: 14,
  },
  inlineAudioText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 13,
  },
  nlPromptText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 22,
    textAlign: "center",
  },
  bigListenBtn: {
    width: 82,
    height: 82,
    borderRadius: 41,
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },
  slowPillSmall: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    marginTop: 14,
  },
  optionsList: {
    gap: 10,
  },
  optionBtn: {
    minHeight: 56,
    borderRadius: 15,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  optionText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 16,
    flex: 1,
    paddingRight: 8,
  },

  /* Bottom Dock */
  bottomDock: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    borderTopWidth: 1,
    minHeight: 74,
    justifyContent: "center",
  },
  feedbackRow: {
    marginBottom: 10,
  },
  feedbackTitleWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  feedbackTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 14,
    flex: 1,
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
  primaryBtnText: {
    fontFamily: "NotoSans-Bold",
    color: "#FFFFFF",
    fontSize: 16,
  },
  secondaryBtn: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 15,
  },

  /* Completion Screen */
  completeWrapper: {
    flex: 1,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  completeBadge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  completeTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 26,
    marginBottom: 6,
  },
  completeSub: {
    fontFamily: "NotoSans-Regular",
    fontSize: 14,
    marginBottom: 24,
    textAlign: "center",
  },
  summaryRow: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
    marginBottom: 28,
  },
  summaryBox: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 16,
    alignItems: "center",
  },
  summaryNum: {
    fontFamily: "NotoSans-Bold",
    fontSize: 22,
  },
  summaryLbl: {
    fontFamily: "NotoSans-Regular",
    fontSize: 12,
    marginTop: 4,
  },
  completeActions: {
    width: "100%",
    gap: 10,
  },
  emptyTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 16,
    textAlign: "center",
  },
});
