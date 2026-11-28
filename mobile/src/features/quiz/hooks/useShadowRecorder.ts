import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import {
  createAudioPlayer,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio";
import * as Haptics from "expo-haptics";
import { WordRow } from "../../../db/schema";
import { suraytAudio } from "../../../engine/audio";

export type PlaybackPhase = "idle" | "native" | "user";

/**
 * Beheert houd-ingedrukt audio-opname en sequentiële A/B-vergelijking (Native -> Gebruiker).
 */
export function useShadowRecorder(word: WordRow) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const [isRecording, setIsRecording] = useState(false);
  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const [playbackPhase, setPlaybackPhase] = useState<PlaybackPhase>("idle");
  const [hintText, setHintText] = useState<string | null>(null);

  const recordStartRef = useRef<number>(0);
  const timer1Ref = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timer2Ref = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    return () => clearTimers();
  }, [word.id]);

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
    } catch {
      setIsRecording(false);
      setHintText("Kon microfoon niet starten");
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
    } catch {}
  };

  const resetRecording = () => {
    Haptics.selectionAsync();
    setRecordedUri(null);
    setPlaybackPhase("idle");
  };

  return {
    isRecording,
    recordedUri,
    playbackPhase,
    hintText,
    playABComparison,
    handlePressIn,
    handlePressOut,
    resetRecording,
  };
}
