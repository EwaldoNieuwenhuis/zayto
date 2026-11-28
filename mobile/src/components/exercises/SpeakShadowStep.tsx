import React, { useEffect, useRef, useState } from "react";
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
import {
  createAudioPlayer,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../theme/colors";
import { WordRow } from "../../db/schema";
import { suraytAudio } from "../../engine/audio";
import { DualScriptText } from "../typography/DualScriptText";

type PlaybackPhase = "idle" | "native" | "user";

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
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const [isRecording, setIsRecording] = useState(false);
  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const [playbackPhase, setPlaybackPhase] = useState<PlaybackPhase>("idle");
  const [hintText, setHintText] = useState<string | null>(null);

  const recordStartRef = useRef<number>(0);
  const timer1Ref = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timer2Ref = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pulseScale = useSharedValue(1);
  const pulseOpacity = useSharedValue(0);

  const clearTimers = () => {
    if (timer1Ref.current) clearTimeout(timer1Ref.current);
    if (timer2Ref.current) clearTimeout(timer2Ref.current);
  };

  useEffect(() => {
    setIsRecording(false);
    setRecordedUri(null);
    setPlaybackPhase("idle");
    setHintText(null);
    suraytAudio.playPronunciation(word.id, word.audioUrl, 1.0);
    return () => {
      clearTimers();
    };
  }, [word.id]);

  useEffect(() => {
    if (isRecording) {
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
  }, [isRecording]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: pulseOpacity.value,
    transform: [{ scale: pulseScale.value }],
  }));

  const playABComparison = async (userUri: string) => {
    clearTimers();
    setPlaybackPhase("native");
    await suraytAudio.playPronunciation(word.id, word.audioUrl, 1.0);

    timer1Ref.current = setTimeout(() => {
      Haptics.selectionAsync();
      setPlaybackPhase("user");
      try {
        const player = createAudioPlayer(userUri);
        player.play();
      } catch {}

      timer2Ref.current = setTimeout(() => {
        setPlaybackPhase("idle");
      }, 1500);
    }, 1350);
  };

  const handlePressIn = async () => {
    if (Platform.OS === "web") return;
    try {
      clearTimers();
      setPlaybackPhase("idle");
      setHintText(null);

      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setHintText("Geef microfoontoestemming om jezelf op te nemen");
        return;
      }

      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
      recordStartRef.current = Date.now();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setIsRecording(true);
    } catch (err) {
      setIsRecording(false);
      setHintText("Kon microfoon niet starten");
      console.warn("SpeakShadowStep start fout:", err);
    }
  };

  const handlePressOut = async () => {
    if (!isRecording) return;
    const elapsedMs = Date.now() - recordStartRef.current;
    setIsRecording(false);

    try {
      await recorder.stop();
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });

      if (elapsedMs < 300) {
        setHintText("Houd de knop iets langer ingedrukt tijdens het spreken");
        return;
      }

      const uri = recorder.uri;
      if (uri) {
        setRecordedUri(uri);
        await playABComparison(uri);
      }
    } catch (err) {
      console.warn("SpeakShadowStep stop fout:", err);
    }
  };

  const isWeb = Platform.OS === "web";

  return (
    <View style={styles.wrapper}>
      {/* Woordkaart met heldere Serto & schone uitspraak */}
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

        {/* A/B Tijdlijn: 1. Native -> 2. Jij */}
        <View style={styles.abTimeline}>
          <Pressable
            onPress={() => suraytAudio.playPronunciation(word.id, word.audioUrl, 1.0)}
            style={[
              styles.abPill,
              {
                backgroundColor:
                  playbackPhase === "native" ? theme.primary : theme.surface,
                borderColor:
                  playbackPhase === "native" ? theme.primary : theme.border,
              },
            ]}
          >
            <Volume2
              size={14}
              color={playbackPhase === "native" ? "#FFFFFF" : theme.textSecondary}
            />
            <Text
              style={[
                styles.abPillText,
                {
                  color:
                    playbackPhase === "native" ? "#FFFFFF" : theme.textPrimary,
                },
              ]}
            >
              1. Native
            </Text>
          </Pressable>

          <ArrowRight size={14} color={theme.textMuted} />

          <Pressable
            disabled={!recordedUri}
            onPress={() => recordedUri && playABComparison(recordedUri)}
            style={[
              styles.abPill,
              {
                backgroundColor:
                  playbackPhase === "user"
                    ? theme.olive
                    : recordedUri
                    ? theme.oliveSoft
                    : "transparent",
                borderColor:
                  playbackPhase === "user" || recordedUri
                    ? theme.olive
                    : theme.border,
                borderStyle: recordedUri ? "solid" : "dashed",
              },
            ]}
          >
            <Mic
              size={14}
              color={
                playbackPhase === "user"
                  ? "#FFFFFF"
                  : recordedUri
                  ? theme.olive
                  : theme.textMuted
              }
            />
            <Text
              style={[
                styles.abPillText,
                {
                  color:
                    playbackPhase === "user"
                      ? "#FFFFFF"
                      : recordedUri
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

      {/* Primaire Houd-ingedrukt Microfoonknop (of A/B evaluatie na opname) */}
      {!isWeb && !recordedUri && (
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
              onPressIn={handlePressIn}
              onPressOut={handlePressOut}
              style={({ pressed }) => [
                styles.holdMicBtn,
                {
                  backgroundColor: isRecording ? theme.error : theme.primary,
                  transform: [{ scale: pressed ? 0.96 : 1 }],
                },
              ]}
            >
              <Mic size={30} color="#FFFFFF" />
            </Pressable>
          </View>

          <Text style={[styles.holdCaption, { color: theme.textPrimary }]}>
            {isRecording
              ? "Spreek nu in… laat los om te vergelijken"
              : "Houd ingedrukt om in te spreken"}
          </Text>

          {hintText && (
            <Text style={[styles.hintText, { color: theme.terracotta }]}>
              {hintText}
            </Text>
          )}
        </View>
      )}

      {/* Na opname: Vergelijk opnieuw + Nog eens / Klinkt goed (+5 XP) */}
      {!isWeb && recordedUri && (
        <View style={styles.evalStage}>
          <Pressable
            onPress={() => playABComparison(recordedUri)}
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
              onPress={() => {
                Haptics.selectionAsync();
                setRecordedUri(null);
                setPlaybackPhase("idle");
              }}
              style={[
                styles.retryBtn,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <RotateCcw size={16} color={theme.textSecondary} />
              <Text style={[styles.retryText, { color: theme.textPrimary }]}>
                Nog eens
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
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

      {/* Web fallback (geen native recorder) */}
      {isWeb && (
        <View style={styles.evalStage}>
          <Text style={[styles.holdCaption, { color: theme.textSecondary, marginBottom: 14 }]}>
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

      {/* Rustige escape voor stille omgevingen */}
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
  wrapper: {
    width: "100%",
    alignItems: "center",
  },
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
  abPillText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
  },
  recordStage: {
    alignItems: "center",
    marginBottom: 12,
  },
  micRingHolder: {
    width: 104,
    height: 104,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  pulseRing: {
    position: "absolute",
    width: 84,
    height: 84,
    borderRadius: 42,
  },
  holdMicBtn: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: "center",
    justifyContent: "center",
    elevation: 4,
    shadowColor: "#8C1D24",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  holdCaption: {
    fontFamily: "NotoSans-Bold",
    fontSize: 14,
    textAlign: "center",
  },
  hintText: {
    fontFamily: "NotoSans-Regular",
    fontSize: 12,
    marginTop: 6,
    textAlign: "center",
  },
  evalStage: {
    width: "100%",
    gap: 12,
    marginBottom: 8,
  },
  compareAgainBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  compareAgainText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 14,
  },
  evalButtonsRow: {
    flexDirection: "row",
    gap: 10,
  },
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
  retryText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 14,
  },
  doneBtn: {
    flex: 1.4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 14,
    borderRadius: 14,
  },
  doneText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 14,
    color: "#FFFFFF",
  },
  skipLinkWrap: {
    marginTop: 18,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  skipLinkText: {
    fontFamily: "NotoSans-Regular",
    fontSize: 13,
  },
});
