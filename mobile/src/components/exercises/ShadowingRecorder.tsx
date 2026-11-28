import React, { useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Mic, RotateCcw, Square, Volume2 } from "lucide-react-native";
import {
  createAudioPlayer,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../theme/colors";
import { suraytAudio } from "../../engine/audio";

interface ShadowingRecorderProps {
  wordId: string;
  nativeAudioUrl?: string | null;
  compact?: boolean;
}

/**
 * A/B Shadowing component (zonder ASR):
 * Gebruiker spreekt het woord in -> bij stoppen speelt de app direct
 * Native MP3 -> eigen opname achter elkaar af.
 */
export const ShadowingRecorder: React.FC<ShadowingRecorderProps> = ({
  wordId,
  nativeAudioUrl,
  compact = false,
}) => {
  const theme = useSuryoyeTheme();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const playbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setRecordedUri(null);
    return () => {
      if (playbackTimerRef.current) clearTimeout(playbackTimerRef.current);
    };
  }, [wordId]);

  if (Platform.OS === "web") {
    return null;
  }

  const playABComparison = async (userUri: string) => {
    await suraytAudio.playPronunciation(wordId, nativeAudioUrl, 1.0);
    if (playbackTimerRef.current) clearTimeout(playbackTimerRef.current);
    playbackTimerRef.current = setTimeout(() => {
      try {
        const userPlayer = createAudioPlayer(userUri);
        userPlayer.play();
      } catch {}
    }, 1350);
  };

  const handleToggleRecord = async () => {
    try {
      if (!isRecording) {
        const perm = await requestRecordingPermissionsAsync();
        if (!perm.granted) return;
        await setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
        });
        await recorder.prepareToRecordAsync();
        recorder.record();
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        setIsRecording(true);
      } else {
        await recorder.stop();
        await setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
        });
        Haptics.selectionAsync();
        setIsRecording(false);
        const uri = recorder.uri;
        if (uri) {
          setRecordedUri(uri);
          await playABComparison(uri);
        }
      }
    } catch (err) {
      setIsRecording(false);
      console.warn("ShadowingRecorder fout:", err);
    }
  };

  if (compact) {
    return (
      <Pressable
        onPress={handleToggleRecord}
        accessibilityLabel={isRecording ? "Stop opname" : "Spreek na"}
        style={({ pressed }) => [
          styles.circleBtn,
          {
            backgroundColor: isRecording
              ? theme.error
              : recordedUri
              ? theme.oliveSoft
              : theme.surface,
            borderColor: isRecording
              ? theme.error
              : recordedUri
              ? theme.olive
              : theme.border,
            opacity: pressed ? 0.82 : 1,
          },
        ]}
      >
        {isRecording ? (
          <Square size={16} color="#FFFFFF" fill="#FFFFFF" />
        ) : recordedUri ? (
          <RotateCcw size={18} color={theme.olive} />
        ) : (
          <Mic size={19} color={theme.textSecondary} />
        )}
      </Pressable>
    );
  }

  return (
    <View style={styles.row}>
      <Pressable
        onPress={handleToggleRecord}
        style={({ pressed }) => [
          styles.recBtn,
          {
            backgroundColor: isRecording ? theme.error : theme.surface,
            borderColor: isRecording ? theme.error : theme.border,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        {isRecording ? (
          <Square size={15} color="#FFFFFF" fill="#FFFFFF" />
        ) : (
          <Mic size={16} color={theme.primary} />
        )}
        <Text
          style={[
            styles.recText,
            { color: isRecording ? "#FFFFFF" : theme.textPrimary },
          ]}
        >
          {isRecording ? "Stop" : "Spreek na"}
        </Text>
      </Pressable>

      {recordedUri && !isRecording && (
        <Pressable
          onPress={() => playABComparison(recordedUri)}
          style={[
            styles.replayBtn,
            { backgroundColor: theme.oliveSoft, borderColor: theme.olive },
          ]}
        >
          <Volume2 size={14} color={theme.olive} />
          <Text style={[styles.replayText, { color: theme.olive }]}>
            Vergelijk
          </Text>
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  circleBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 12,
  },
  recBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  recText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 13,
  },
  replayBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  replayText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
  },
});
