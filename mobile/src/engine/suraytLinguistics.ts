import { WordRow } from "../db/schema";

/**
 * Strips parenthetical Syriac grammatical annotations such as (ܐܬܹ), (ܐܰܬ݂), (ܥܡ)
 * and stray kashida/tatweel connectors from a Serto string.
 */
export function cleanSertoDisplay(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .replace(/\s*\([^)]*\)/g, "")
    .replace(/\u0640/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Splits a Western Syriac (Serto) word into Unicode grapheme clusters
 * (base letter \u0710-\u072F + following Zow'e vowels/diacritics \u0730-\u074A).
 * Returns clusters in logical (RTL typing) order.
 */
export function splitSertoGraphemes(serto: string): string[] {
  const cleaned = cleanSertoDisplay(serto);
  if (!cleaned) return [];
  // Keep only the primary headword when commas/slashes are present
  const clean = cleaned.split(/[,،/]/)[0].trim();
  const clusters: string[] = [];
  const chars = Array.from(clean);

  for (const ch of chars) {
    const code = ch.codePointAt(0) ?? 0;
    // Skip whitespace and punctuation
    if (/\s/.test(ch) || /[.,;:!?()[\]{}"'«»\-–—]/.test(ch)) {
      continue;
    }
    const isCombining =
      (code >= 0x0730 && code <= 0x074a) ||
      (code >= 0x0300 && code <= 0x036f) ||
      code === 0x0711;

    if (isCombining && clusters.length > 0) {
      clusters[clusters.length - 1] += ch;
    } else if (code >= 0x0710 && code <= 0x072f) {
      clusters.push(ch);
    }
  }
  return clusters;
}

// Syriac letters that only join to the right (never to the following letter on the left)
const SYRIAC_RIGHT_JOIN_ONLY = new Set([
  0x0710, // Alaph ܐ
  0x0715, // Dalath ܕ
  0x0717, // He ܗ
  0x0718, // Waw ܘ
  0x0719, // Zain ܙ
  0x0728, // Sadhe ܨ
  0x072a, // Rish ܪ
  0x072c, // Taw ܬ
]);

const ZWJ = "\u200D";

function canJoinLeft(grapheme: string): boolean {
  const baseCode = grapheme.codePointAt(0) ?? 0;
  return baseCode >= 0x0710 && baseCode <= 0x072f && !SYRIAC_RIGHT_JOIN_ONLY.has(baseCode);
}

/**
 * Formats a single Serto letter tile in its true contextual form (initial/medial/final)
 * via Unicode Zero-Width Joiner (\u200D), respecting right-join-only letters.
 */
export function formatContextualSertoTile(
  graphemes: string[],
  index: number
): string {
  const current = graphemes[index];
  if (!current) return "";

  const joinsFromRight = index > 0 && canJoinLeft(graphemes[index - 1]);
  const joinsToLeft = index < graphemes.length - 1 && canJoinLeft(current);

  return `${joinsFromRight ? ZWJ : ""}${current}${joinsToLeft ? ZWJ : ""}`;
}

export interface SertoTileChunk {
  raw: string;
  display: string;
}

/**
 * Builds legible Serto tiles:
 * - Short words (2-4 letters): individual contextual letter tiles.
 * - Longer words (5+ letters): grouped into connected 2-3 letter syllable chunks
 *   to avoid tiny dot-like isolated letters and keep multi-row grids compact.
 */
export function buildSertoTileChunks(serto: string): SertoTileChunk[] {
  const graphemes = splitSertoGraphemes(serto);
  if (graphemes.length === 0) return [];

  if (graphemes.length <= 4) {
    return graphemes.map((raw, idx) => ({
      raw,
      display: formatContextualSertoTile(graphemes, idx),
    }));
  }

  const chunks: SertoTileChunk[] = [];
  let i = 0;
  while (i < graphemes.length) {
    // Avoid a lone 1-letter tail at the end by grouping the last 3 together:
    // 5 -> 2+3; 6 -> 2+2+2; 7 -> 2+2+3; 8 -> 2+2+2+2
    const remaining = graphemes.length - i;
    const take = remaining === 3 ? 3 : Math.min(2, remaining);
    const slice = graphemes.slice(i, i + take);
    const raw = slice.join("");

    const joinsFromRight = i > 0 && canJoinLeft(graphemes[i - 1]);
    const joinsToLeft =
      i + take < graphemes.length && canJoinLeft(slice[slice.length - 1]);
    const display = `${joinsFromRight ? ZWJ : ""}${raw}${joinsToLeft ? ZWJ : ""}`;

    chunks.push({ raw, display });
    i += take;
  }

  return chunks;
}

/**
 * Strips raw dictionary annotations such as (m.), (f.), (pl.), (v.), (L.3) from Latin display.
 */
export function cleanLatinDisplay(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .replace(/\s*\((?:m\.|f\.|v\.|pl\.|sg\.|L\.\d+|m\.\/f\.)\)/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Normalizes Latin Surayt input for diacritic-tolerant comparison.
 */
export function normalizeForTypingCheck(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[ʻ'’`´.,?!:;()\-]/g, "")
    .replace(/š/g, "s")
    .replace(/č/g, "c")
    .replace(/ġ/g, "g")
    .replace(/ḥ/g, "h")
    .replace(/ṭ/g, "t")
    .replace(/ṣ/g, "s")
    .replace(/ḏ/g, "d")
    .replace(/ṯ/g, "t")
    .replace(/ž/g, "z")
    .replace(/ë/g, "e")
    .replace(/\s+/g, " ");
}

export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array(n + 1).fill(0)
  );
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

export type TypingVerdict = "exact" | "almost" | "wrong";

export interface PhoneticTypingResult {
  verdict: TypingVerdict;
  isCorrect: boolean;
  expectedDisplay: string;
}

/**
 * Evaluates phonetic Latin input against both suraytLat and all variants in suraytLatSearch
 * (e.g., 'slomo' and 'shlomo' for 'šlomo'). 1 typo on words >= 4 chars counts as 'almost' (correct).
 */
export function evaluatePhoneticTyping(
  userInput: string,
  target: WordRow
): PhoneticTypingResult {
  const cleanUser = normalizeForTypingCheck(userInput);
  const expectedDisplay = target.suraytLat;

  if (!cleanUser) {
    return { verdict: "wrong", isCorrect: false, expectedDisplay };
  }

  // Collect all valid variants (e.g., "slomo", "shlomo", and primary form before commas)
  const rawCandidates = new Set<string>();
  rawCandidates.add(target.suraytLat);
  rawCandidates.add(target.suraytLat.split(/[,/]/)[0]);
  if (target.suraytLatSearch) {
    for (const part of target.suraytLatSearch.split(/\s+/)) {
      if (part.trim()) rawCandidates.add(part.trim());
    }
    rawCandidates.add(target.suraytLatSearch);
  }

  let bestDist = Infinity;
  let bestLen = 1;
  for (const cand of rawCandidates) {
    const cleanCand = normalizeForTypingCheck(cand);
    if (!cleanCand) continue;
    const dist = levenshteinDistance(cleanUser, cleanCand);
    if (dist < bestDist) {
      bestDist = dist;
      bestLen = cleanCand.length;
    }
  }

  if (bestDist === 0) {
    return { verdict: "exact", isCorrect: true, expectedDisplay };
  }
  if (bestDist === 1 && bestLen >= 4) {
    return { verdict: "almost", isCorrect: true, expectedDisplay };
  }
  return { verdict: "wrong", isCorrect: false, expectedDisplay };
}

/**
 * Extracts a simplified consonant skeleton for phonological similarity (minimal pairs).
 */
function consonantSkeleton(text: string): string {
  return normalizeForTypingCheck(text)
    .replace(/[aeiouy\s]/g, "")
    .replace(/q/g, "k")
    .replace(/x/g, "h");
}

/**
 * Selects phonologically similar distractors for audio-only questions (minimal pairs / shared sounds).
 */
export function pickPhonologicalDistractors(
  target: WordRow,
  pool: WordRow[],
  count = 3
): WordRow[] {
  const targetSkel = consonantSkeleton(target.suraytLat);
  const targetNl = target.translationNl.trim().toLowerCase();
  const targetLat = target.suraytLat.trim().toLowerCase();

  const seenNl = new Set<string>([targetNl]);
  const seenLat = new Set<string>([targetLat]);

  const scored: { word: WordRow; score: number }[] = [];

  for (const cand of pool) {
    if (cand.id === target.id) continue;
    const nlKey = cand.translationNl.trim().toLowerCase();
    const latKey = cand.suraytLat.trim().toLowerCase();
    if (!nlKey || !latKey || seenNl.has(nlKey) || seenLat.has(latKey)) continue;

    const candSkel = consonantSkeleton(cand.suraytLat);
    let score = 0;

    // Bonus for shared initial or final consonant
    if (targetSkel[0] && targetSkel[0] === candSkel[0]) score += 3;
    if (
      targetSkel.length > 1 &&
      targetSkel[targetSkel.length - 1] === candSkel[candSkel.length - 1]
    ) {
      score += 2;
    }
    // Bonus for small Levenshtein distance in consonant skeleton
    const skelDist = levenshteinDistance(targetSkel, candSkel);
    score += Math.max(0, 5 - skelDist);
    // Bonus for similar word length
    const lenDiff = Math.abs(target.suraytLat.length - cand.suraytLat.length);
    score += Math.max(0, 3 - lenDiff);
    // Small random jitter so the exact same 3 distractors do not always appear
    score += Math.random() * 1.5;

    scored.push({ word: cand, score });
  }

  scored.sort((a, b) => b.score - a.score);

  const chosen: WordRow[] = [];
  for (const entry of scored) {
    const nlKey = entry.word.translationNl.trim().toLowerCase();
    const latKey = entry.word.suraytLat.trim().toLowerCase();
    if (seenNl.has(nlKey) || seenLat.has(latKey)) continue;
    seenNl.add(nlKey);
    seenLat.add(latKey);
    chosen.push(entry.word);
    if (chosen.length === count) break;
  }

  return chosen;
}
