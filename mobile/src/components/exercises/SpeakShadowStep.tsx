import React, { useEffect } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { ArrowRight, Check, Mic, RotateCcw, Volume2 } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../theme/colors";
import { WordRow } from "../../db/schema";
import { suraytAudio } from "../../engine/audio";
import { DualScriptText } from "../typography/DualScriptText";
import { useShadowRecorder } from "../../features/quiz/hooks/useShadowRecorder";

interface SpeakShadowStepProps {
  word: WordRow;
  onComplete: () => void;
  onSkipSpeakingSession: () => void;
}

export const SpeakShadowStep: React.FC<SpeakShadowStepProps> = ({
  word,
  onComplete,
  onSkipSpeakingSession,
}) => {
  const theme = useSuryoyeTheme();
  const rec = useShadowRecorder(word);

  const pulseScale = useSharedValue(1);
  const pulseOpacity = useSharedValue(0);

  useEffect(() => {
    if (rec.isRecording) {
      pulseOpacity.value = withTiming(0.35, { duration: 150 });
      pulseScale.value = withRepeat(
        withSequence(
          withTiming(1.38, { duration: 650, easing: Easing.out(Easing.quad) }),
          withTiming(1.02, { duration: 650, easing: Easing.in(Easing.quad) })
        ),
        -1,
        false
      );
    } else {
      pulseOpacity.value = withTiming(0, { duration: 150 });
      pulseScale.value = withTiming(1, { duration: 150 });
    }
  }, [rec.isRecording]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: pulseOpacity.value,
    transform: [{ scale: pulseScale.value }],
  }));

  const isWeb = Platform.OS === "web";

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.wordCard,
          { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
        ]}
      >
        <DualScriptText
          serto={word.suraytSerto}
          latin={word.suraytLat}
          variant="hero"
          align="center"
        />

        <Text style={[styles.translationNl, { color: theme.textSecondary }]}>
          {word.translationNl}
        </Text>

        <View style={styles.abTimeline}>
          <Pressable
            onPress={() =>
              suraytAudio.playPronunciation(word.id, word.audioUrl, 1.0)
            }
            style={[
              styles.abPill,
              {
                backgroundColor:
                  rec.playbackPhase === "native" ? theme.primary : theme.surface,
                borderColor:
                  rec.playbackPhase === "native" ? theme.primary : theme.border,
              },
            ]}
          >
            <Volume2
              size={14}
              color={
                rec.playbackPhase === "native" ? "#FFFFFF" : theme.textSecondary
              }
            />
            <Text
              style={[
                styles.abPillText,
                {
                  color:
                    rec.playbackPhase === "native"
                      ? "#FFFFFF"
                      : theme.textPrimary,
                },
              ]}
            >
              1. Native
            </Text>
          </Pressable>

          <ArrowRight size={14} color={theme.textMuted} />

          <Pressable
            disabled={!rec.recordedUri}
            onPress={() =>
              rec.recordedUri && rec.playABComparison(rec.recordedUri)
            }
            style={[
              styles.abPill,
              {
                backgroundColor:
                  rec.playbackPhase === "user"
                    ? theme.olive
                    : rec.recordedUri
                    ? theme.oliveSoft
                    : "transparent",
                borderColor:
                  rec.playbackPhase === "user" || rec.recordedUri
                    ? theme.olive
                    : theme.border,
                borderStyle: rec.recordedUri ? "solid" : "dashed",
              },
            ]}
          >
            <Mic
              size={14}
              color={
                rec.playbackPhase === "user"
                  ? "#FFFFFF"
                  : rec.recordedUri
                  ? theme.olive
                  : theme.textMuted
              }
            />
            <Text
              style={[
                styles.abPillText,
                {
                  color:
                    rec.playbackPhase === "user"
                      ? "#FFFFFF"
                      : rec.recordedUri
                      ? theme.olive
                      : theme.textMuted,
                },
              ]}
            >
              2. Jouw stem
            </Text>
          </Pressable>
        </View>
      </View>

      {!isWeb && !rec.recordedUri && (
        <View style={styles.recordStage}>
          <View style={styles.micRingHolder}>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.pulseRing,
                { backgroundColor: theme.error },
                pulseStyle,
              ]}
            />
            <Pressable
              onPressIn={rec.handlePressIn}
              onPressOut={rec.handlePressOut}
              style={({ pressed }) => [
                styles.holdMicBtn,
                {
                  backgroundColor: rec.isRecording ? theme.error : theme.primary,
                  transform: [{ scale: pressed ? 0.96 : 1 }],
                },
              ]}
            >
              <Mic size={30} color="#FFFFFF" />
            </Pressable>
          </View>

          <Text style={[styles.holdCaption, { color: theme.textPrimary }]}>
            {rec.isRecording
              ? "Spreek nu in… laat los om te vergelijken"
              : "Houd ingedrukt om in te spreken"}
          </Text>

          {rec.hintText && (
            <Text style={[styles.hintText, { color: theme.terracotta }]}>
              {rec.hintText}
            </Text>
          )}
        </View>
      )}

      {!isWeb && rec.recordedUri && (
        <View style={styles.evalStage}>
          <Pressable
            onPress={() => rec.playABComparison(rec.recordedUri!)}
            style={[
              styles.compareAgainBtn,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Volume2 size={16} color={theme.textPrimary} />
            <Text style={[styles.compareAgainText, { color: theme.textPrimary }]}>
              Vergelijk opnieuw (Native → Jij)
            </Text>
          </Pressable>

          <View style={styles.evalButtonsRow}>
            <Pressable
              onPress={rec.resetRecording}
              style={[
                styles.retryBtn,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                },
              ]}
            >
              <RotateCcw size={16} color={theme.textSecondary} />
              <Text style={[styles.retryText, { color: theme.textPrimary }]}>
                Nog eens
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                Haptics.notificationAsync(
                  Haptics.NotificationFeedbackType.Success
                );
                onComplete();
              }}
              style={[styles.doneBtn, { backgroundColor: theme.olive }]}
            >
              <Check size={17} color="#FFFFFF" strokeWidth={2.8} />
              <Text style={styles.doneText}>Klinkt goed (+5 XP)</Text>
            </Pressable>
          </View>
        </View>
      )}

      {isWeb && (
        <View style={styles.evalStage}>
          <Text
            style={[
              styles.holdCaption,
              { color: theme.textSecondary, marginBottom: 14 },
            ]}
          >
            Zeg het woord hardop na (opname & vergelijking werkt op je telefoon)
          </Text>
          <Pressable
            onPress={onComplete}
            style={[styles.doneBtn, { backgroundColor: theme.olive }]}
          >
            <Check size={17} color="#FFFFFF" strokeWidth={2.8} />
            <Text style={styles.doneText}>Uitgesproken (+5 XP)</Text>
          </Pressable>
        </View>
      )}

      <Pressable
        onPress={() => {
          Haptics.selectionAsync();
          onSkipSpeakingSession();
        }}
        hitSlop={10}
        style={styles.skipLinkWrap}
      >
        <Text style={[styles.skipLinkText, { color: theme.textMuted }]}>
          Kan nu niet spreken
        </Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { width: "100%", alignItems: "center" },
  wordCard: {
    width: "100%",
    borderRadius: 24,
    borderWidth: 1,
    paddingVertical: 26,
    paddingHorizontal: 20,
    alignItems: "center",
    marginBottom: 24,
  },
  translationNl: {
    fontFamily: "NotoSans-Bold",
    fontSize: 18,
    marginTop: 10,
    textAlign: "center",
  },
  abTimeline: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginTop: 20,
  },
  abPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  abPillText: { fontFamily: "NotoSans-Bold", fontSize: 12 },
  recordStage: { alignItems: "center", marginBottom: 12 },
  micRingHolder: {
    width: 104,
    height: 104,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  pulseRing: { position: "absolute", width: 84, height: 84, borderRadius: 42 },
  holdMicBtn: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: "center",
    justifyContent: "center",
    elevation: 4,
  },
  holdCaption: { fontFamily: "NotoSans-Bold", fontSize: 14, textAlign: "center" },
  hintText: {
    fontFamily: "NotoSans-Regular",
    fontSize: 12,
    marginTop: 6,
    textAlign: "center",
  },
  evalStage: { width: "100%", gap: 12, marginBottom: 8 },
  compareAgainBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  compareAgainText: { fontFamily: "NotoSans-Bold", fontSize: 14 },
  evalButtonsRow: { flexDirection: "row", gap: 10 },
  retryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  retryText: { fontFamily: "NotoSans-Bold", fontSize: 14 },
  doneBtn: {
    flex: 1.4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 14,
    borderRadius: 14,
  },
  doneText: { fontFamily: "NotoSans-Bold", fontSize: 14, color: "#FFFFFF" },
  skipLinkWrap: { marginTop: 18, paddingVertical: 6, paddingHorizontal: 12 },
  skipLinkText: { fontFamily: "NotoSans-Regular", fontSize: 13 },
});
