import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { File, Directory, Paths } from "expo-file-system";
import * as Haptics from "expo-haptics";
import { Platform } from "react-native";
import { resolveBundledAudioUri } from "./offlineAudioResolver";

const ALLOWED_REMOTE_AUDIO_HOSTS = new Set(["textbook.surayt.com"]);
const SAFE_CACHE_KEY_RE = /^[A-Za-z0-9_-]{1,128}$/;

/**
 * Validates that a remote audio URL uses HTTPS and points to an allowlisted host.
 */
export function isAllowedRemoteAudioUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    return ALLOWED_REMOTE_AUDIO_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Validates a cache filename stem, rejecting path separators, traversal, and control chars.
 */
export function sanitizeCacheKey(rawKey: string): string | null {
  const trimmed = (rawKey || "").trim();
  if (!SAFE_CACHE_KEY_RE.test(trimmed)) {
    return null;
  }
  return trimmed;
}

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
   * Resolves a playable URI from bundled Android APK assets, local offline cache, or remote URL.
   */
  private async resolveSourceUri(
    cacheKey: string,
    remoteAudioUrl?: string | null
  ): Promise<string | null> {
    if (!remoteAudioUrl) {
      return null;
    }

    // 1. Prefer bundled Android APK asset for instant 100% offline playback
    const bundledUri = resolveBundledAudioUri(remoteAudioUrl, Platform.OS);
    if (bundledUri) {
      return bundledUri;
    }

    const remoteAllowed = isAllowedRemoteAudioUrl(remoteAudioUrl);

    // 2. Fallback on mobile: use local offline cache via Expo FileSystem File API
    if (Platform.OS !== "web" && this.cacheDir) {
      const safeKey = sanitizeCacheKey(cacheKey);
      if (!safeKey) {
        return remoteAllowed ? remoteAudioUrl : null;
      }
      const cachedFile = new File(this.cacheDir, `${safeKey}.mp3`);
      const cachedSize = cachedFile.exists ? (cachedFile.info().size ?? 0) : 0;
      if (cachedFile.exists && cachedSize > 1024) {
        return cachedFile.uri;
      }
      if (remoteAllowed) {
        try {
          if (cachedFile.exists) {
            cachedFile.delete();
          }
          const downloaded = await File.downloadFileAsync(remoteAudioUrl, cachedFile, {
            idempotent: true,
          });
          const newSize = downloaded.exists ? (downloaded.info().size ?? 0) : 0;
          if (newSize > 1024) {
            return downloaded.uri;
          }
          if (downloaded.exists) {
            downloaded.delete();
          }
          return null;
        } catch {
          return remoteAudioUrl;
        }
      }
      return null;
    }

    // 3. On web: stream directly from the allowlisted HTTPS remote URL
    return remoteAllowed ? remoteAudioUrl : null;
  }

  /**
   * Plays pronunciation audio for a word, letter, or sentence with subtle haptic feedback.
   * Automatically falls back to fallbackAudioUrl (audioAltUrl) if the primary source is unavailable.
   */
  public async playPronunciation(
    itemId: string,
    remoteAudioUrl?: string | null,
    playbackRate = 1.0,
    fallbackAudioUrl?: string | null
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

      let sourceUri = await this.resolveSourceUri(itemId, remoteAudioUrl);
      if (!sourceUri && fallbackAudioUrl && fallbackAudioUrl !== remoteAudioUrl) {
        sourceUri = await this.resolveSourceUri(`${itemId}_alt`, fallbackAudioUrl);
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
