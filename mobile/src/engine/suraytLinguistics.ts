import { WordRow } from "../db/schema";

/**
 * Stript Syrische grammaticale annotaties tussen haakjes zoals (ܐܬܹ), (ܐܰܬ݂), (ܥܡ)
 * en losse kashida/verbindingsstreepjes uit een Serto-string.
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
 * Splits een West-Syrisch (Serto) woord in losse Unicode-letterclusters
 * (basisletter \u0710-\u072F + direct volgende Zow'e klinkertekens/diacritica \u0730-\u074A).
 * Retourneert de clusters in logische (RTL-typ) volgorde.
 */
export function splitSertoGraphemes(serto: string): string[] {
  const cleaned = cleanSertoDisplay(serto);
  if (!cleaned) return [];
  // Neem alleen het eerste hoofdbegrip als er komma's/slashes in staan
  const clean = cleaned.split(/[,،/]/)[0].trim();
  const clusters: string[] = [];
  const chars = Array.from(clean);

  for (const ch of chars) {
    const code = ch.codePointAt(0) ?? 0;
    // Sla spaties en leestekens over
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

// Syrische letters die alleen naar rechts verbinden (niet naar de volgende letter links)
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
 * Geeft een losse Serto-lettertegel de echte contextuele vorm (begin/midden/eind)
 * via Unicode Zero-Width Joiner (\u200D), rekening houdend met niet-links-verbindende letters.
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
 * Bouwt leesbare Serto-tegels:
 * - Korte woorden (2-4 letters): losse contextuele lettertegels.
 * - Langere woorden (5+ letters): gegroepeerd in verbonden 2-letter lettergrepen
 *   zodat er geen piepkleine stip-letters ontstaan en lange woorden compact blijven.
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
    // Voorkom een eenzame 1-letter staart aan het eind door de laatste 3 als 3 of 2+1 te verdelen:
    // bij 5 letters -> 2 + 3; bij 6 -> 2 + 2 + 2; bij 7 -> 2 + 2 + 3; bij 8 -> 2 + 2 + 2 + 2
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
 * Stript rauwe woordenboek-annotaties zoals (m.), (f.), (pl.), (v.), (L.3) uit Latijnse weergave.
 */
export function cleanLatinDisplay(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .replace(/\s*\((?:m\.|f\.|v\.|pl\.|sg\.|L\.\d+|m\.\/f\.)\)/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Normaliseert Latijnse Surayt-invoer voor diakriet-tolerante vergelijking.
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
 * Evalueert fonetische Latijnse invoer tegen zowel suraytLat als alle varianten in suraytLatSearch
 * (bijv. 'slomo' en 'shlomo' voor 'šlomo'). 1 typfout bij woorden >= 4 tekens telt als 'almost' (goed).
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

  // Verzamel alle geldige varianten (bijv. "slomo", "shlomo", en eerste vorm bij komma's)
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
 * Extraheert een vereenvoudigd medeklinker-skelet voor fonologische gelijkenis (minimale paren).
 */
function consonantSkeleton(text: string): string {
  return normalizeForTypingCheck(text)
    .replace(/[aeiouy\s]/g, "")
    .replace(/q/g, "k")
    .replace(/x/g, "h");
}

/**
 * Kiest fonologisch verwante afleiders voor puur-luistervragen (minimale paren / gedeelde klanken).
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

    // Bonus voor gedeelde begin- of eindklank
    if (targetSkel[0] && targetSkel[0] === candSkel[0]) score += 3;
    if (
      targetSkel.length > 1 &&
      targetSkel[targetSkel.length - 1] === candSkel[candSkel.length - 1]
    ) {
      score += 2;
    }
    // Bonus voor kleine Levenshtein-afstand in medeklinkerskelet
    const skelDist = levenshteinDistance(targetSkel, candSkel);
    score += Math.max(0, 5 - skelDist);
    // Bonus voor vergelijkbare woordlengte
    const lenDiff = Math.abs(target.suraytLat.length - cand.suraytLat.length);
    score += Math.max(0, 3 - lenDiff);
    // Klein beetje ruis zodat niet altijd exact dezelfde 3 verschijnen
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
