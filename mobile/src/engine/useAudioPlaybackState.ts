import { useSyncExternalStore } from "react";
import { AudioPlaybackSnapshot, suraytAudio } from "./audio";

/**
 * Subscribes a React component to live pronunciation playback state
 * (active item ID, loading/playing/error status) from SuraytAudioManager.
 */
export function useAudioPlaybackState(): AudioPlaybackSnapshot {
  return useSyncExternalStore(
    suraytAudio.subscribe,
    suraytAudio.getPlaybackState,
    suraytAudio.getPlaybackState
  );
}
