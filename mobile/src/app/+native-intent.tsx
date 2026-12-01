/**
 * Sanitizes incoming external deep links (`zayto://...`) before Expo Router resolves them.
 * Blocks external apps or web pages from directly launching state-mutating exam or
 * remediation routes without user interaction inside the app.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string {
  void initial;
  const normalized = (path || "").trim();
  if (!normalized) {
    return "/";
  }

  let pathname = normalized;
  let search = "";
  const queryIdx = normalized.indexOf("?");
  if (queryIdx >= 0) {
    pathname = normalized.slice(0, queryIdx);
    search = normalized.slice(queryIdx + 1);
  }

  const lowerPath = pathname.toLowerCase();
  if (lowerPath === "/exam" || lowerPath.startsWith("/exam/")) {
    return "/(tabs)/learn";
  }

  if (lowerPath.startsWith("/lesson/")) {
    const params = new URLSearchParams(search);
    if (params.get("mode") === "remediation" || params.has("examKey")) {
      return "/(tabs)/learn";
    }
  }

  return normalized;
}
