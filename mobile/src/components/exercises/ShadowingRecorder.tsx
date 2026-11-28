import React, { useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Mic, Square, Volume2 } from "lucide-react-native";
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
}

/**
 * A/B Shadowing component (zonder ASR):
 * Gebruiker spreekt het woord in -> bij stoppen speelt de app direct
 * Native MP3 -> eigen opname achter elkaar af voor directe zelf-vergelijking.
 */
export const ShadowingRecorder: React.FC<ShadowingRecorderProps> = ({
  wordId,
  nativeAudioUrl,
}) => {
  const theme = useSuryoyeTheme();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const playbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setRecordedUri(null);
    setStatusNote(null);
    return () => {
      if (playbackTimerRef.current) clearTimeout(playbackTimerRef.current);
    };
  }, [wordId]);

  // Op web geen native expo-audio recorder tonen
  if (Platform.OS === "web") {
    return null;
  }

  const playABComparison = async (userUri: string) => {
    setStatusNote("Native → Jij");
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
        if (!perm.granted) {
          setStatusNote("Microfoon niet toegestaan");
          return;
        }
        await setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
        });
        await recorder.prepareToRecordAsync();
        recorder.record();
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        setIsRecording(true);
        setStatusNote("Spreek nu in…");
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
      setStatusNote("Kon niet opnemen");
      console.warn("ShadowingRecorder fout:", err);
    }
  };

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
          {isRecording ? "Stop & vergelijk" : "Spreek na"}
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
            {statusNote ?? "A/B"}
          </Text>
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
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
