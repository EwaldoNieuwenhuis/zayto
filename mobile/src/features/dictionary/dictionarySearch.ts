import type { WordRow } from "../../db/schema";
import {
  cleanLatinDisplay,
  cleanSertoDisplay,
  levenshteinDistance,
} from "../../engine/suraytLinguistics";

export interface DictionarySearchIndex {
  nlPrimary: string;
  nlVariants: string[];
  nlWords: string[];
  nlNoteWords: string[];
  latPrimary: string;
  latSearchNormalized: string;
  latVariants: string[];
  latTokens: string[];
  sertoFull: string;
  sertoVariants: string[];
  sertoTokens: string[];
}

export interface ParsedSearchQuery {
  latin: string;
  latinTokens: string[];
  serto: string;
  sertoTokens: string[];
  hasSyriac: boolean;
  isEmpty: boolean;
}

const SYRIAC_LETTER_RE = /[\u0710-\u072F]/;
const SYRIAC_DIACRITICS_RE = /[\u0730-\u074A\u0711\u0640]/g;
const PARENTHETICAL_RE = /\(([^)]*)(?:\)|$)/g;
const LATIN_VARIANT_SPLIT_RE = /[,;/]/;
const SERTO_VARIANT_SPLIT_RE = /[,;܆/،]/;

/**
 * Normalizes Dutch and Surayt Latin text for diacritic-tolerant, case-insensitive search.
 * Strips combining diacritics (NFD), normalizes curly apostrophes and Cyrillic homoglyphs.
 */
export function normalizeSearchText(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\u0435/g, "e")
    .replace(/[’‘`´]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Normalizes Western Syriac (Serto) text by stripping parenthetical notes and
 * Syriac Zow'e vocalization marks so vocalized and unvocalized queries match equally.
 */
export function normalizeSertoSearch(raw?: string | null): string {
  if (!raw) return "";
  return cleanSertoDisplay(raw).replace(SYRIAC_DIACRITICS_RE, "").replace(/\s+/g, " ").trim();
}

function dedupe(values: string[]): string[] {
  if (values.length <= 1) return values;
  return Array.from(new Set(values));
}

function tokenizeLatin(normalized: string): string[] {
  if (!normalized) return [];
  const rawTokens = normalized.split(/[^a-z0-9']+/);
  const tokens: string[] = [];
  for (let i = 0; i < rawTokens.length; i += 1) {
    const token = rawTokens[i].replace(/^'+|'+$/g, "");
    if (token.length > 0) {
      tokens.push(token);
    }
  }
  return dedupe(tokens);
}

function tokenizeSerto(normalized: string): string[] {
  if (!normalized) return [];
  const rawTokens = normalized.split(/[\s,;:!?()[\]{}"'«»\-/܆،.]+/);
  const tokens: string[] = [];
  for (let i = 0; i < rawTokens.length; i += 1) {
    const token = rawTokens[i];
    if (token.length > 0 && SYRIAC_LETTER_RE.test(token)) {
      tokens.push(token);
    }
  }
  return dedupe(tokens);
}

/**
 * Precomputes structured, normalized search fields for a single dictionary word once per
 * catalog load so keystroke filtering performs zero regex or Unicode normalization work.
 */
export function buildDictionarySearchIndex(word: WordRow): DictionarySearchIndex {
  const rawNl = word.translationNl ?? "";
  const noteSegments: string[] = [];
  PARENTHETICAL_RE.lastIndex = 0;
  let match = PARENTHETICAL_RE.exec(rawNl);
  while (match !== null) {
    if (match[1]) {
      noteSegments.push(match[1]);
    }
    match = PARENTHETICAL_RE.exec(rawNl);
  }

  const primaryNlRaw = rawNl.replace(PARENTHETICAL_RE, " ");
  const nlPrimary = normalizeSearchText(primaryNlRaw);
  const nlVariants = dedupe(
    primaryNlRaw
      .split(LATIN_VARIANT_SPLIT_RE)
      .map((part) => normalizeSearchText(part))
      .filter((part) => part.length > 0)
  );
  const nlWords = tokenizeLatin(nlPrimary);
  const nlNoteWords = tokenizeLatin(normalizeSearchText(noteSegments.join(" ")));

  const cleanLatRaw = cleanLatinDisplay(word.suraytLat).replace(PARENTHETICAL_RE, " ");
  const latPrimary = normalizeSearchText(cleanLatRaw);
  const latSearchNormalized = normalizeSearchText(word.suraytLatSearch);
  const latVariants = dedupe(
    cleanLatRaw
      .split(LATIN_VARIANT_SPLIT_RE)
      .map((part) => normalizeSearchText(part))
      .filter((part) => part.length > 0)
  );
  const latTokens = dedupe([...tokenizeLatin(latPrimary), ...tokenizeLatin(latSearchNormalized)]);

  const rawSerto = word.suraytSertoUnvocalized || word.suraytSerto || "";
  const sertoFull = normalizeSertoSearch(rawSerto);
  const sertoVariants = dedupe(
    sertoFull
      .split(SERTO_VARIANT_SPLIT_RE)
      .map((part) => part.trim())
      .filter((part) => part.length > 0 && SYRIAC_LETTER_RE.test(part))
  );
  const sertoTokens = tokenizeSerto(sertoFull);

  return {
    nlPrimary,
    nlVariants,
    nlWords,
    nlNoteWords,
    latPrimary,
    latSearchNormalized,
    latVariants,
    latTokens,
    sertoFull,
    sertoVariants,
    sertoTokens,
  };
}

/**
 * Parses and normalizes a raw user search query once per keystroke.
 */
export function parseSearchQuery(rawQuery: string): ParsedSearchQuery {
  const hasSyriac = SYRIAC_LETTER_RE.test(rawQuery);
  const serto = hasSyriac ? normalizeSertoSearch(rawQuery) : "";
  const sertoTokens = hasSyriac ? tokenizeSerto(serto) : [];
  const latin = hasSyriac ? "" : normalizeSearchText(rawQuery);
  const latinTokens = hasSyriac ? [] : tokenizeLatin(latin);

  return {
    latin,
    latinTokens,
    serto,
    sertoTokens,
    hasSyriac,
    isEmpty: !latin && !serto,
  };
}

function hasExact(list: string[], needle: string): boolean {
  for (let i = 0; i < list.length; i += 1) {
    if (list[i] === needle) return true;
  }
  return false;
}

function hasPrefix(list: string[], needle: string): boolean {
  for (let i = 0; i < list.length; i += 1) {
    if (list[i].startsWith(needle)) return true;
  }
  return false;
}

function allTokensMatchPrefix(queryTokens: string[], targetTokens: string[]): boolean {
  if (queryTokens.length === 0 || targetTokens.length === 0) return false;
  for (let i = 0; i < queryTokens.length; i += 1) {
    if (!hasPrefix(targetTokens, queryTokens[i])) {
      return false;
    }
  }
  return true;
}

/**
 * Computes a tiered relevance score for a single indexed entry against a parsed query.
 * Returns 0 when the entry does not match.
 */
export function scoreDictionarySearchIndex(
  index: DictionarySearchIndex,
  parsed: ParsedSearchQuery
): number {
  if (parsed.isEmpty) return 0;

  if (parsed.hasSyriac) {
    const q = parsed.serto;
    if (!q || !index.sertoFull) return 0;
    if (hasExact(index.sertoVariants, q)) return 100;
    if (hasExact(index.sertoTokens, q)) return 95;
    if (hasPrefix(index.sertoVariants, q)) return 80;
    if (hasPrefix(index.sertoTokens, q)) return 70;
    if (
      parsed.sertoTokens.length >= 2 &&
      allTokensMatchPrefix(parsed.sertoTokens, index.sertoTokens)
    ) {
      return 60;
    }
    if (q.length >= 2 && index.sertoFull.includes(q)) return 30;
    return 0;
  }

  const q = parsed.latin;
  if (!q) return 0;

  // Tier 1: Exact match on Dutch synonym variant or Surayt Latin variant
  if (hasExact(index.nlVariants, q) || hasExact(index.latVariants, q)) {
    return 100;
  }

  // Tier 2: Exact token match in Surayt Latin search forms (e.g. "slomo", "shlomo", "adno")
  if (hasExact(index.latTokens, q)) {
    return 95;
  }

  // Tier 3: Exact whole word in primary Dutch translation (e.g. "op" in "op mij")
  if (hasExact(index.nlWords, q)) {
    return 90;
  }

  // Tier 4: Exact multi-word phrase match in primary Dutch or Latin
  if (
    parsed.latinTokens.length >= 2 &&
    (index.nlPrimary.includes(q) ||
      index.latPrimary.includes(q) ||
      index.latSearchNormalized.includes(q))
  ) {
    return 85;
  }

  // Tier 5: Prefix of a primary Dutch variant or Surayt Latin variant
  if (hasPrefix(index.nlVariants, q) || hasPrefix(index.latVariants, q)) {
    return 80;
  }

  // Tier 6: Prefix of any word in primary Dutch or Surayt Latin tokens
  if (hasPrefix(index.nlWords, q) || hasPrefix(index.latTokens, q)) {
    return 70;
  }

  // Tier 7: Multi-word query where every token matches a word prefix
  if (
    parsed.latinTokens.length >= 2 &&
    (allTokensMatchPrefix(parsed.latinTokens, index.nlWords) ||
      allTokensMatchPrefix(parsed.latinTokens, index.latTokens))
  ) {
    return 60;
  }

  // Tier 8: Word-start prefix inside parenthetical Dutch notes (e.g. "vader" -> "(vaderskant)")
  // Never matches mid-word substrings like "oor" inside "(voorzetsel ...)".
  if (q.length >= 3 && hasPrefix(index.nlNoteWords, q)) {
    return 40;
  }

  // Tier 9: Compound / mid-word substring match in primary text for queries >= 4 chars
  // Allows "huis" -> "ziekenhuis" while preventing "oor" -> "spoorlijn" or "in" -> "kind".
  if (
    q.length >= 4 &&
    (index.nlPrimary.includes(q) ||
      index.latPrimary.includes(q) ||
      index.latSearchNormalized.includes(q))
  ) {
    return 25;
  }

  return 0;
}

function hasCloseTypo(candidates: string[], query: string): boolean {
  const qLen = query.length;
  for (let i = 0; i < candidates.length; i += 1) {
    const cand = candidates[i];
    if (Math.abs(cand.length - qLen) > 1) continue;
    if (levenshteinDistance(query, cand) <= 1) {
      return true;
    }
  }
  return false;
}

function scoreTypoFallback(index: DictionarySearchIndex, parsed: ParsedSearchQuery): number {
  if (parsed.hasSyriac || parsed.latinTokens.length !== 1 || parsed.latin.length < 4) {
    return 0;
  }
  const q = parsed.latin;
  if (hasCloseTypo(index.nlVariants, q) || hasCloseTypo(index.latVariants, q)) {
    return 15;
  }
  if (hasCloseTypo(index.latTokens, q) || hasCloseTypo(index.nlWords, q)) {
    return 10;
  }
  return 0;
}

/**
 * Filters and ranks items by relevance against a raw search query.
 * Falls back to 1-character Levenshtein tolerance only when strict matching yields 0 results.
 */
export function rankSearchMatches<T>(
  items: T[],
  getIndex: (item: T) => DictionarySearchIndex,
  getSortKey: (item: T) => string,
  getPrimaryLength: (item: T) => number,
  rawQuery: string
): T[] {
  const parsed = parseSearchQuery(rawQuery);
  if (parsed.isEmpty) return items;

  const scored: { item: T; score: number; primaryLength: number; sortKey: string }[] = [];

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const score = scoreDictionarySearchIndex(getIndex(item), parsed);
    if (score > 0) {
      scored.push({
        item,
        score,
        primaryLength: getPrimaryLength(item),
        sortKey: getSortKey(item),
      });
    }
  }

  if (
    scored.length === 0 &&
    !parsed.hasSyriac &&
    parsed.latinTokens.length === 1 &&
    parsed.latin.length >= 4
  ) {
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      const fallbackScore = scoreTypoFallback(getIndex(item), parsed);
      if (fallbackScore > 0) {
        scored.push({
          item,
          score: fallbackScore,
          primaryLength: getPrimaryLength(item),
          sortKey: getSortKey(item),
        });
      }
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.primaryLength !== b.primaryLength) return a.primaryLength - b.primaryLength;
    if (a.sortKey < b.sortKey) return -1;
    if (a.sortKey > b.sortKey) return 1;
    return 0;
  });

  return scored.map((entry) => entry.item);
}
