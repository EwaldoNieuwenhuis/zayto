import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { File, Directory, Paths } from "expo-file-system";
import * as Haptics from "expo-haptics";
import { Platform } from "react-native";
import { resolveBundledAudioUri } from "./offlineAudioResolver";

class SuraytAudioManager {
  private currentPlayer: any = null;
  private isConfigured = false;
  private cacheDir: Directory | null = null;

  private async ensureConfigured(): Promise<void> {
    if (this.isConfigured) return;

    if (Platform.OS !== "web") {
      try {
        await setAudioModeAsync({
          playsInSilentMode: true,
        });
      } catch (err) {
        console.warn("Failed to configure audio mode:", err);
      }

      try {
        this.cacheDir = new Directory(Paths.cache, "surayt_audio_cache");
        if (!this.cacheDir.exists) {
          this.cacheDir.create({ idempotent: true });
        }
      } catch (err) {
        console.warn("Failed to create audio cache directory:", err);
      }
    }
    this.isConfigured = true;
  }

  /**
   * Plays pronunciation audio for a word or sentence with subtle haptic feedback.
   */
  public async playPronunciation(
    itemId: string,
    remoteAudioUrl?: string | null,
    playbackRate = 1.0
  ): Promise<boolean> {
    try {
      await this.ensureConfigured();
      if (Platform.OS !== "web") {
        await Haptics.selectionAsync();
      }

      if (this.currentPlayer) {
        try {
          if (typeof this.currentPlayer.pause === "function") {
            this.currentPlayer.pause();
          }
          if (typeof this.currentPlayer.release === "function") {
            this.currentPlayer.release();
          } else if (typeof this.currentPlayer.remove === "function") {
            this.currentPlayer.remove();
          }
        } catch {}
        this.currentPlayer = null;
      }

      // 1. Prefer bundled Android APK asset for instant 100% offline playback
      let sourceUri: string | null = resolveBundledAudioUri(remoteAudioUrl, Platform.OS);

      // 2. Fallback on mobile: use local offline cache via Expo FileSystem File API
      if (!sourceUri && Platform.OS !== "web" && this.cacheDir) {
        const cachedFile = new File(this.cacheDir, `${itemId}.mp3`);
        const cachedSize = cachedFile.exists ? (cachedFile.info().size ?? 0) : 0;
        if (cachedFile.exists && cachedSize > 1024) {
          sourceUri = cachedFile.uri;
        } else if (remoteAudioUrl && remoteAudioUrl.startsWith("http")) {
          try {
            if (cachedFile.exists) {
              cachedFile.delete();
            }
            const downloaded = await File.downloadFileAsync(remoteAudioUrl, cachedFile, {
              idempotent: true,
            });
            const newSize = downloaded.exists ? (downloaded.info().size ?? 0) : 0;
            if (newSize > 1024) {
              sourceUri = downloaded.uri;
            } else {
              if (downloaded.exists) downloaded.delete();
              sourceUri = remoteAudioUrl;
            }
          } catch {
            sourceUri = remoteAudioUrl;
          }
        }
      } else if (!sourceUri && remoteAudioUrl && remoteAudioUrl.startsWith("http")) {
        // On web: stream directly from the remote URL
        sourceUri = remoteAudioUrl;
      }

      if (!sourceUri) {
        return false;
      }

      // Web: HTML5 Audio fallback
      if (Platform.OS === "web") {
        if (typeof window !== "undefined" && window.Audio) {
          try {
            const webAudio = new window.Audio();
            webAudio.src = sourceUri;
            webAudio.playbackRate = playbackRate;
            webAudio.onerror = () => {
              // Silently ignore invalid or missing audio sources on web
            };
            await webAudio.play();
            this.currentPlayer = webAudio;
            return true;
          } catch {
            return false;
          }
        }
        return false;
      }

      // Native (iOS & Android via expo-audio in SDK 58)
      const player = createAudioPlayer(sourceUri);
      if (typeof player.setPlaybackRate === "function" && playbackRate !== 1.0) {
        player.setPlaybackRate(playbackRate);
      }
      player.play();
      this.currentPlayer = player;

      return true;
    } catch (error) {
      console.warn(`Failed to play audio for '${itemId}':`, error);
      return false;
    }
  }
}

export const suraytAudio = new SuraytAudioManager();
