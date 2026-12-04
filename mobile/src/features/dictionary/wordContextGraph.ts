import type { DictionaryWordEntry } from "../../core/db/repositories/WordRepository";
import type { SentenceRow, WordRow } from "../../db/schema";
import { cleanLatinDisplay } from "../../engine/suraytLinguistics";
import { normalizeSearchText, normalizeSertoSearch } from "./dictionarySearch";
import { sentenceContainsWord } from "./exampleSentenceMatcher";

export interface BuiltWordContext {
  exampleSentences: SentenceRow[];
  expressions: DictionaryWordEntry[];
  componentWords: DictionaryWordEntry[];
  relatedWords: DictionaryWordEntry[];
}

export type WordDetailContext = BuiltWordContext;

// High-frequency Surayt particles, articles, and prepositions excluded from
// component and lexical-pattern matching so function words do not create noisy links.
const SURAYT_FUNCTION_WORDS = new Set([
  "u",
  "i",
  "a",
  "an",
  "ay",
  "d",
  "de",
  "di",
  "du",
  "da",
  "dan",
  "b",
  "be",
  "bi",
  "bu",
  "ba",
  "ban",
  "l",
  "le",
  "li",
  "lu",
  "la",
  "lan",
  "w",
  "me",
  "mi",
  "mu",
  "ma",
  "man",
  "cal",
  "cam",
  "yo",
  "no",
  "na",
  "lo",
  "ko",
  "ged",
  "ha",
  "hdo",
]);

const LATIN_VARIANT_SPLIT_RE = /[,;/]/;
const PARENTHETICAL_RE = /\([^)]*(?:\)|$)/g;

function extractNormalizedLatinTokens(raw?: string | null): string[] {
  if (!raw) return [];
  const stripped = cleanLatinDisplay(raw).replace(PARENTHETICAL_RE, " ");
  const normalized = normalizeSearchText(stripped);
  if (!normalized) return [];
  const rawTokens = normalized.split(/[^a-z0-9']+/).filter((t) => t.length > 0);
  return Array.from(new Set(rawTokens));
}

function extractPrimaryLatinTokens(raw?: string | null): string[] {
  if (!raw) return [];
  const stripped = cleanLatinDisplay(raw).replace(PARENTHETICAL_RE, " ");
  const firstVariant = stripped.split(LATIN_VARIANT_SPLIT_RE)[0] ?? "";
  const normalized = normalizeSearchText(firstVariant);
  if (!normalized) return [];
  return normalized.split(/[^a-z0-9']+/).filter((t) => t.length > 0);
}

function extractContentTokens(raw?: string | null): string[] {
  return extractNormalizedLatinTokens(raw).filter(
    (tok) => tok.length >= 2 && !SURAYT_FUNCTION_WORDS.has(tok)
  );
}

function extractSingleWordKeys(word: WordRow): Set<string> {
  const keys = new Set<string>();
  const addVariants = (raw?: string | null) => {
    if (!raw) return;
    const cleaned = cleanLatinDisplay(raw).replace(PARENTHETICAL_RE, " ");
    for (const part of cleaned.split(LATIN_VARIANT_SPLIT_RE)) {
      const norm = normalizeSearchText(part);
      if (norm && !norm.includes(" ") && norm.length >= 2 && !SURAYT_FUNCTION_WORDS.has(norm)) {
        keys.add(norm);
      }
    }
  };
  addVariants(word.suraytLat);
  addVariants(word.pluralLat);
  return keys;
}

function extractSertoSingleKeys(word: WordRow): Set<string> {
  const keys = new Set<string>();
  const addSerto = (raw?: string | null) => {
    const norm = normalizeSertoSearch(raw);
    if (!norm) return;
    for (const part of norm.split(/[,;܆/،]+/)) {
      const trimmed = part.trim();
      if (trimmed.length >= 2 && !trimmed.includes(" ")) {
        keys.add(trimmed);
      }
    }
  };
  addSerto(word.suraytSertoUnvocalized || word.suraytSerto);
  addSerto(word.pluralSerto);
  return keys;
}

function extractSertoTokens(raw?: string | null): Set<string> {
  const norm = normalizeSertoSearch(raw);
  if (!norm) return new Set();
  return new Set(
    norm
      .split(/[\s,;:!?()[\]{}"'«»\-/܆،.]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2)
  );
}

function isMultiWordEntry(word: WordRow): boolean {
  return extractPrimaryLatinTokens(word.suraytLat).length >= 2;
}

/**
 * Finds multi-word dictionary expressions that contain the target base word
 * (or its plural form) on whole-word boundaries (e.g., "adno" -> "nqoro di adno").
 */
export function findExpressionsContainingWord(
  word: WordRow,
  catalog: DictionaryWordEntry[],
  limit = 6
): DictionaryWordEntry[] {
  const targetKeys = extractSingleWordKeys(word);
  const targetSertoKeys = extractSertoSingleKeys(word);
  if (targetKeys.size === 0 && targetSertoKeys.size === 0) {
    return [];
  }

  const matches: DictionaryWordEntry[] = [];
  for (let i = 0; i < catalog.length; i += 1) {
    const entry = catalog[i];
    if (entry.word.id === word.id) continue;
    if (!isMultiWordEntry(entry.word)) continue;

    const candTokens = extractNormalizedLatinTokens(entry.word.suraytLat);
    let matched = false;
    for (let j = 0; j < candTokens.length; j += 1) {
      if (targetKeys.has(candTokens[j])) {
        matched = true;
        break;
      }
    }

    if (!matched && targetSertoKeys.size > 0) {
      const candSertoTokens = extractSertoTokens(
        entry.word.suraytSertoUnvocalized || entry.word.suraytSerto
      );
      for (const sKey of targetSertoKeys) {
        if (candSertoTokens.has(sKey)) {
          matched = true;
          break;
        }
      }
    }

    if (matched) {
      matches.push(entry);
    }
  }

  matches.sort((a, b) => {
    const lenDiff = a.word.suraytLat.length - b.word.suraytLat.length;
    if (lenDiff !== 0) return lenDiff;
    return (a.lessonOrderIndex ?? 999) - (b.lessonOrderIndex ?? 999);
  });

  return matches.slice(0, limit);
}

/**
 * For a multi-word dictionary expression (e.g., "nqoro di adno"), finds the single-word
 * dictionary entries that compose it (e.g., "adno" -> "oor"), preserving their SRS state.
 */
export function findComponentWords(
  word: WordRow,
  catalog: DictionaryWordEntry[],
  limit = 4
): DictionaryWordEntry[] {
  if (!isMultiWordEntry(word)) {
    return [];
  }

  const exprTokens = new Set(extractContentTokens(word.suraytLat));
  const exprSertoTokens = extractSertoTokens(word.suraytSertoUnvocalized || word.suraytSerto);
  if (exprTokens.size === 0 && exprSertoTokens.size === 0) {
    return [];
  }

  const components: DictionaryWordEntry[] = [];
  const seenIds = new Set<string>([word.id]);

  for (let i = 0; i < catalog.length; i += 1) {
    const entry = catalog[i];
    if (seenIds.has(entry.word.id)) continue;
    if (isMultiWordEntry(entry.word)) continue;

    const candKeys = extractSingleWordKeys(entry.word);
    let matched = false;
    for (const key of candKeys) {
      if (exprTokens.has(key)) {
        matched = true;
        break;
      }
    }

    if (!matched && exprSertoTokens.size > 0) {
      const candSertoKeys = extractSertoSingleKeys(entry.word);
      for (const sKey of candSertoKeys) {
        if (exprSertoTokens.has(sKey)) {
          matched = true;
          break;
        }
      }
    }

    if (matched) {
      seenIds.add(entry.word.id);
      components.push(entry);
      if (components.length >= limit) break;
    }
  }

  return components;
}

/**
 * Finds genuinely lexically related words sharing a meaningful content token or
 * strong 4+ character stem (e.g., "nqoro di adno" -> "nqoro du carso", "nqoro du riso").
 * Never pads results with unrelated alphabetical lesson peers.
 */
export function findLexicallyRelatedWords(
  word: WordRow,
  catalog: DictionaryWordEntry[],
  excludeIds: Set<string>,
  limit = 4
): DictionaryWordEntry[] {
  const targetContentTokens = extractContentTokens(word.suraytLat);
  const targetTokenSet = new Set(targetContentTokens.filter((t) => t.length >= 3));
  const primaryWord = targetContentTokens[0] ?? "";
  const stemPrefix = primaryWord.length >= 4 ? primaryWord.slice(0, 4) : "";

  if (targetTokenSet.size === 0 && !stemPrefix) {
    return [];
  }

  const scored: { entry: DictionaryWordEntry; score: number }[] = [];

  for (let i = 0; i < catalog.length; i += 1) {
    const entry = catalog[i];
    if (entry.word.id === word.id || excludeIds.has(entry.word.id)) continue;

    const candTokens = extractContentTokens(entry.word.suraytLat);
    let score = 0;

    // Shared meaningful content token (e.g., "nqoro" in "nqoro du carso" & "nqoro du riso")
    for (let j = 0; j < candTokens.length; j += 1) {
      if (targetTokenSet.has(candTokens[j])) {
        score += 10;
      }
    }

    // Shared 4-char primary stem for single-word morphological relatives (e.g., katab / kotaw)
    if (score === 0 && stemPrefix && !isMultiWordEntry(word) && !isMultiWordEntry(entry.word)) {
      const candPrimary = candTokens[0] ?? "";
      if (candPrimary.length >= 4 && candPrimary.startsWith(stemPrefix)) {
        score += 5;
      }
    }

    if (score > 0) {
      scored.push({ entry, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.entry.word.suraytLat.localeCompare(b.entry.word.suraytLat);
  });

  return scored.slice(0, limit).map((s) => s.entry);
}

/**
 * Builds the complete verified detail context for a dictionary word:
 * - componentWords: constituent base words (for multi-word expressions)
 * - expressions: multi-word dictionary expressions containing this base word
 * - exampleSentences: strictly verified multi-word sentences (including plural matches)
 * - relatedWords: genuinely lexically related words (zero unrelated lesson peers)
 */
export function buildWordDetailContext(
  word: WordRow,
  catalog: DictionaryWordEntry[],
  candidateSentences: SentenceRow[]
): BuiltWordContext {
  const componentWords = findComponentWords(word, catalog, 4);
  const expressions = isMultiWordEntry(word) ? [] : findExpressionsContainingWord(word, catalog, 6);

  const excludeIds = new Set<string>([word.id]);
  for (const c of componentWords) excludeIds.add(c.word.id);
  for (const e of expressions) excludeIds.add(e.word.id);

  const relatedWords = findLexicallyRelatedWords(word, catalog, excludeIds, 4);

  const exampleSentences: SentenceRow[] = [];
  const seenSentenceTexts = new Set<string>();
  for (let i = 0; i < candidateSentences.length; i += 1) {
    if (exampleSentences.length >= 3) break;
    const candidate = candidateSentences[i];
    if (!sentenceContainsWord(candidate, word)) continue;
    const dedupeKey = normalizeSearchText(candidate.suraytLat);
    if (seenSentenceTexts.has(dedupeKey)) continue;
    seenSentenceTexts.add(dedupeKey);
    exampleSentences.push(candidate);
  }

  return {
    exampleSentences,
    expressions,
    componentWords,
    relatedWords,
  };
}
