import defaultManifest from "./bundledAudioManifest.json";

export interface BundledAudioManifest {
  bundled: boolean;
  files: string[];
}

const DEFAULT_MANIFEST = defaultManifest as BundledAudioManifest;
const DEFAULT_FILE_SET = new Set<string>(
  DEFAULT_MANIFEST.bundled ? DEFAULT_MANIFEST.files : []
);

/**
 * Extracts the canonical .mp3 filename from a Surayt remote audio URL.
 * Example: "https://textbook.surayt.com/files/14219.mp3" -> "14219.mp3"
 */
export function extractAudioFilename(remoteAudioUrl?: string | null): string | null {
  if (!remoteAudioUrl) return null;
  const trimmed = remoteAudioUrl.trim();
  if (!trimmed) return null;

  const withoutQuery = trimmed.split(/[?#]/)[0];
  const lastSlash = withoutQuery.lastIndexOf("/");
  const basename = lastSlash >= 0 ? withoutQuery.slice(lastSlash + 1) : withoutQuery;

  if (!basename || !basename.toLowerCase().endsWith(".mp3")) {
    return null;
  }
  return basename;
}

/**
 * Resolves a bundled Android APK asset URI ("asset:///audio/<filename>.mp3") when
 * the app is running a standalone Android build with offline audio assets staged.
 * Returns null in Expo Go, web, iOS, or when the file is not present in the manifest.
 */
export function resolveBundledAudioUri(
  remoteAudioUrl: string | null | undefined,
  platformOS: string,
  manifestOverride?: BundledAudioManifest
): string | null {
  if (platformOS !== "android") {
    return null;
  }

  const filename = extractAudioFilename(remoteAudioUrl);
  if (!filename) {
    return null;
  }

  if (manifestOverride) {
    if (!manifestOverride.bundled || !manifestOverride.files.includes(filename)) {
      return null;
    }
    return `asset:///audio/${filename}`;
  }

  if (!DEFAULT_MANIFEST.bundled || !DEFAULT_FILE_SET.has(filename)) {
    return null;
  }

  return `asset:///audio/${filename}`;
}
