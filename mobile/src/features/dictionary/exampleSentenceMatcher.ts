import type { SentenceRow, WordRow } from "../../db/schema";
import { cleanLatinDisplay, cleanSertoDisplay } from "../../engine/suraytLinguistics";

export interface HighlightSegment {
  text: string;
  highlighted: boolean;
}

const TOKEN_SPLIT_RE = /([^\s.,;:!?()[\]"'«»܆܇/]+)/g;
const VARIANT_SPLIT_RE = /[,;܆/]+/;
const LATIN_COMBINING_RE = /[\u0300-\u036f]/g;
const SYRIAC_DIACRITICS_RE = /[\u0730-\u074A\u0640\u2009\u200C\u200D]/g;

interface IndexedToken {
  raw: string;
  normalized: string;
  partIndex: number;
}

function normalizeToken(raw: string, mode: "latin" | "serto"): string {
  if (mode === "serto") {
    return raw.replace(SYRIAC_DIACRITICS_RE, "").trim();
  }
  return raw.normalize("NFD").replace(LATIN_COMBINING_RE, "").toLowerCase().trim();
}

function extractVariantTokenLists(rawTarget: string, mode: "latin" | "serto"): string[][] {
  const cleaned = mode === "serto" ? cleanSertoDisplay(rawTarget) : cleanLatinDisplay(rawTarget);
  if (!cleaned) return [];

  const variants = cleaned
    .split(VARIANT_SPLIT_RE)
    .map((part) => part.trim())
    .filter(Boolean);

  const lists: string[][] = [];
  for (const variant of variants) {
    const rawTokens = variant.match(TOKEN_SPLIT_RE) ?? [];
    const normalized = rawTokens
      .map((tok) => normalizeToken(tok, mode))
      .filter((tok) => tok.length > 0);
    if (normalized.length > 0) {
      const joinedLength = normalized.join("").length;
      if (joinedLength >= 2) {
        lists.push(normalized);
      }
    }
  }
  return lists;
}

function tokenizeParts(text: string, mode: "latin" | "serto"): {
  parts: string[];
  tokens: IndexedToken[];
} {
  const parts = text.split(TOKEN_SPLIT_RE);
  const tokens: IndexedToken[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    if (!part) continue;
    if (i % 2 === 1) {
      const normalized = normalizeToken(part, mode);
      if (normalized.length > 0) {
        tokens.push({ raw: part, normalized, partIndex: i });
      }
    }
  }
  return { parts, tokens };
}

function findMatchedPartRanges(
  tokens: IndexedToken[],
  variantLists: string[][]
): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  if (tokens.length === 0 || variantLists.length === 0) return ranges;

  // Prefer longer variants first so multi-word expressions highlight cleanly
  const sortedVariants = variantLists.slice().sort((a, b) => b.length - a.length);

  for (let i = 0; i < tokens.length; i += 1) {
    for (const variant of sortedVariants) {
      if (i + variant.length > tokens.length) continue;
      let allMatch = true;
      for (let j = 0; j < variant.length; j += 1) {
        if (tokens[i + j].normalized !== variant[j]) {
          allMatch = false;
          break;
        }
      }
      if (allMatch) {
        ranges.push([tokens[i].partIndex, tokens[i + variant.length - 1].partIndex]);
        i += variant.length - 1;
        break;
      }
    }
  }

  return ranges;
}

const NUMBERED_LIST_PREFIX_RE = /^\d+\.\s/;

/**
 * Returns true only when a sentence has a non-empty Dutch translation,
 * filtering out untranslated lesson headings.
 */
export function hasValidDutchTranslation(sentence: Pick<SentenceRow, "translationNl">): boolean {
  const trimmed = (sentence.translationNl ?? "").trim();
  return trimmed.length > 0 && trimmed.toLowerCase() !== "schule";
}

/**
 * Returns true only when a sentence represents genuine multi-word usage context
 * rather than a single-word heading, numbered vocabulary list item, or tautological
 * repetition of the target headword itself.
 */
export function isMeaningfulExampleSentence(
  sentence: Pick<SentenceRow, "suraytLat" | "translationNl">,
  word: Pick<WordRow, "suraytLat" | "suraytLatSearch">
): boolean {
  if (!hasValidDutchTranslation(sentence)) {
    return false;
  }

  const trimmedLat = (sentence.suraytLat ?? "").trim();
  if (!trimmedLat || NUMBERED_LIST_PREFIX_RE.test(trimmedLat)) {
    return false;
  }

  const { tokens: sentenceTokens } = tokenizeParts(trimmedLat, "latin");
  if (sentenceTokens.length < 2) {
    return false;
  }

  const sentenceJoined = sentenceTokens.map((t) => t.normalized).join(" ");
  const headwordVariants = [
    ...extractVariantTokenLists(word.suraytLat, "latin"),
    ...extractVariantTokenLists(word.suraytLatSearch, "latin"),
  ];
  for (const variant of headwordVariants) {
    if (variant.join(" ") === sentenceJoined) {
      return false;
    }
  }

  return true;
}

/**
 * Returns true only when the sentence is a meaningful multi-word example containing
 * the dictionary word (or its plural form) on whole-word boundaries in either Latin
 * transliteration or unvocalized Serto.
 */
export function sentenceContainsWord(
  sentence: Pick<SentenceRow, "suraytLat" | "suraytSerto" | "suraytSertoUnvocalized" | "translationNl">,
  word: Pick<
    WordRow,
    "suraytLat" | "suraytLatSearch" | "suraytSerto" | "suraytSertoUnvocalized"
  > &
    Partial<Pick<WordRow, "pluralLat" | "pluralSerto">>
): boolean {
  if (!isMeaningfulExampleSentence(sentence, word)) {
    return false;
  }

  const latVariants = [
    ...extractVariantTokenLists(word.suraytLat, "latin"),
    ...extractVariantTokenLists(word.suraytLatSearch, "latin"),
    ...(word.pluralLat ? extractVariantTokenLists(word.pluralLat, "latin") : []),
  ];
  if (latVariants.length > 0 && sentence.suraytLat) {
    const { tokens } = tokenizeParts(sentence.suraytLat, "latin");
    if (findMatchedPartRanges(tokens, latVariants).length > 0) {
      return true;
    }
  }

  const sertoTarget = word.suraytSerto || word.suraytSertoUnvocalized;
  const sertoSource = sentence.suraytSerto || sentence.suraytSertoUnvocalized;
  const sertoVariants = [
    ...extractVariantTokenLists(sertoTarget, "serto"),
    ...(word.pluralSerto ? extractVariantTokenLists(word.pluralSerto, "serto") : []),
  ];
  if (sertoVariants.length > 0 && sertoSource) {
    const { tokens } = tokenizeParts(sertoSource, "serto");
    if (findMatchedPartRanges(tokens, sertoVariants).length > 0) {
      return true;
    }
  }

  return false;
}

/**
 * Splits a sentence into alternating plain and highlighted segments where whole-word
 * matches of the target word (or optional extra forms such as plurals) occur,
 * preserving original diacritics and Serto vowels.
 */
export function splitTextWithHighlight(
  text: string,
  target: string,
  mode: "latin" | "serto",
  extraTargets?: string | null
): HighlightSegment[] {
  if (!text) return [];
  const variantLists = [
    ...extractVariantTokenLists(target, mode),
    ...(extraTargets ? extractVariantTokenLists(extraTargets, mode) : []),
  ];
  if (variantLists.length === 0) {
    return [{ text, highlighted: false }];
  }

  const { parts, tokens } = tokenizeParts(text, mode);
  const ranges = findMatchedPartRanges(tokens, variantLists);
  if (ranges.length === 0) {
    return [{ text, highlighted: false }];
  }

  const highlightedPartIndices = new Set<number>();
  for (const [startIdx, endIdx] of ranges) {
    for (let idx = startIdx; idx <= endIdx; idx += 1) {
      highlightedPartIndices.add(idx);
    }
  }

  const segments: HighlightSegment[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    if (!part) continue;
    const isHighlighted = highlightedPartIndices.has(i);
    const prev = segments[segments.length - 1];
    if (prev && prev.highlighted === isHighlighted) {
      prev.text += part;
    } else {
      segments.push({ text: part, highlighted: isHighlighted });
    }
  }

  return segments;
}
