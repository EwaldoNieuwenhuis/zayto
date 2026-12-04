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

export type AudioPlaybackStatus = "idle" | "loading" | "playing" | "error";

export interface AudioPlaybackSnapshot {
  activeItemId: string | null;
  status: AudioPlaybackStatus;
  errorItemId: string | null;
}

type AudioStateListener = () => void;

const IDLE_SNAPSHOT: AudioPlaybackSnapshot = {
  activeItemId: null,
  status: "idle",
  errorItemId: null,
};

export class SuraytAudioManager {
  private currentPlayer: any = null;
  private playerSubscription: { remove?: () => void } | null = null;
  private isConfigured = false;
  private cacheDir: Directory | null = null;
  private activeRequestId = 0;
  private state: AudioPlaybackSnapshot = IDLE_SNAPSHOT;
  private listeners = new Set<AudioStateListener>();

  public getPlaybackState = (): AudioPlaybackSnapshot => {
    return this.state;
  };

  public subscribe = (listener: AudioStateListener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private setState(next: AudioPlaybackSnapshot): void {
    if (
      this.state.activeItemId === next.activeItemId &&
      this.state.status === next.status &&
      this.state.errorItemId === next.errorItemId
    ) {
      return;
    }
    this.state = next;
    for (const listener of this.listeners) {
      listener();
    }
  }

  private disposeCurrentPlayer(): void {
    if (this.playerSubscription) {
      try {
        this.playerSubscription.remove?.();
      } catch {}
      this.playerSubscription = null;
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
  }

  /**
   * Stops any active or pending audio playback and resets playback state to idle.
   */
  public stop(): void {
    this.activeRequestId += 1;
    this.disposeCurrentPlayer();
    this.setState(IDLE_SNAPSHOT);
  }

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
   * Toggles pronunciation playback: stops immediately if the same item is already
   * loading or playing, otherwise starts playing the requested item.
   */
  public async togglePronunciation(
    itemId: string,
    remoteAudioUrl?: string | null,
    playbackRate = 1.0,
    fallbackAudioUrl?: string | null
  ): Promise<boolean> {
    if (
      this.state.activeItemId === itemId &&
      (this.state.status === "loading" || this.state.status === "playing")
    ) {
      this.stop();
      return false;
    }
    return this.playPronunciation(itemId, remoteAudioUrl, playbackRate, fallbackAudioUrl);
  }

  /**
   * Plays pronunciation audio for a word, letter, or sentence with subtle haptic feedback.
   * Automatically falls back to fallbackAudioUrl (audioAltUrl) if the primary source is unavailable.
   * Uses a monotonic request token so overlapping async requests never play out of order.
   */
  public async playPronunciation(
    itemId: string,
    remoteAudioUrl?: string | null,
    playbackRate = 1.0,
    fallbackAudioUrl?: string | null
  ): Promise<boolean> {
    const requestId = ++this.activeRequestId;
    this.disposeCurrentPlayer();
    this.setState({ activeItemId: itemId, status: "loading", errorItemId: null });

    try {
      await this.ensureConfigured();
      if (requestId !== this.activeRequestId) {
        return false;
      }

      if (Platform.OS !== "web") {
        try {
          await Haptics.selectionAsync();
        } catch {}
        if (requestId !== this.activeRequestId) {
          return false;
        }
      }

      let sourceUri = await this.resolveSourceUri(itemId, remoteAudioUrl);
      if (requestId !== this.activeRequestId) {
        return false;
      }

      if (!sourceUri && fallbackAudioUrl && fallbackAudioUrl !== remoteAudioUrl) {
        sourceUri = await this.resolveSourceUri(`${itemId}_alt`, fallbackAudioUrl);
        if (requestId !== this.activeRequestId) {
          return false;
        }
      }

      if (!sourceUri) {
        this.setState({ activeItemId: null, status: "error", errorItemId: itemId });
        return false;
      }

      // Web: HTML5 Audio fallback
      if (Platform.OS === "web") {
        if (typeof window !== "undefined" && window.Audio) {
          try {
            const webAudio = new window.Audio();
            webAudio.src = sourceUri;
            webAudio.playbackRate = playbackRate;
            webAudio.onended = () => {
              if (requestId === this.activeRequestId) {
                this.currentPlayer = null;
                this.setState(IDLE_SNAPSHOT);
              }
            };
            webAudio.onerror = () => {
              if (requestId === this.activeRequestId) {
                this.currentPlayer = null;
                this.setState({ activeItemId: null, status: "error", errorItemId: itemId });
              }
            };
            await webAudio.play();
            if (requestId !== this.activeRequestId) {
              try {
                webAudio.pause();
              } catch {}
              return false;
            }
            this.currentPlayer = webAudio;
            this.setState({ activeItemId: itemId, status: "playing", errorItemId: null });
            return true;
          } catch {
            if (requestId === this.activeRequestId) {
              this.setState({ activeItemId: null, status: "error", errorItemId: itemId });
            }
            return false;
          }
        }
        this.setState({ activeItemId: null, status: "error", errorItemId: itemId });
        return false;
      }

      // Native (iOS & Android via expo-audio in SDK 58)
      const player = createAudioPlayer(sourceUri);
      if (requestId !== this.activeRequestId) {
        try {
          player.release?.();
        } catch {}
        return false;
      }

      if (typeof player.addListener === "function") {
        this.playerSubscription = player.addListener("playbackStatusUpdate", (status: any) => {
          if (requestId !== this.activeRequestId) return;
          if (status?.didJustFinish) {
            this.disposeCurrentPlayer();
            this.setState(IDLE_SNAPSHOT);
          }
        });
      }

      if (typeof player.setPlaybackRate === "function" && playbackRate !== 1.0) {
        player.setPlaybackRate(playbackRate);
      }
      player.play();
      this.currentPlayer = player;
      this.setState({ activeItemId: itemId, status: "playing", errorItemId: null });

      return true;
    } catch (error) {
      console.warn(`Failed to play audio for '${itemId}':`, error);
      if (requestId === this.activeRequestId) {
        this.disposeCurrentPlayer();
        this.setState({ activeItemId: null, status: "error", errorItemId: itemId });
      }
      return false;
    }
  }
}

export const suraytAudio = new SuraytAudioManager();
