import { cleanLatinDisplay } from "../../engine/suraytLinguistics";

export const DICT_LAYOUT_HEIGHTS = {
  quickLinks: 46,
  header: 40,
  wordCompact: 69,
  wordStacked: 125,
} as const;

export const DICTIONARY_SEARCH_EXAMPLES = ["huis", "slomo", "bayto"] as const;

const SERTO_SYNONYM_SEPARATOR_RE = /[,;܆/]/;

const CEFR_RANK: Record<string, number> = {
  A1: 1,
  A2: 2,
  B1: 3,
  B2: 4,
  C1: 5,
  C2: 6,
};

/**
 * Maps a vertical touch coordinate inside the A-Z rail to a clamped alphabet index.
 */
export function resolveAlphabetIndexFromY(
  relativeY: number,
  railHeight: number,
  itemCount: number,
  paddingVertical = 6
): number {
  if (itemCount <= 0) return -1;
  const usableHeight = Math.max(1, railHeight - paddingVertical * 2);
  const adjustedY = relativeY - paddingVertical;
  const ratio = adjustedY / usableHeight;
  const rawIndex = Math.floor(ratio * itemCount);
  return Math.max(0, Math.min(itemCount - 1, rawIndex));
}

/**
 * Formats a Dutch word count label ("1 woord" / "1.835 woorden").
 */
export function formatWordCountLabel(count: number): string {
  return count === 1 ? "1 woord" : `${count.toLocaleString("nl-NL")} woorden`;
}

/**
 * Formats a lesson title without duplicating an existing "Les X:" or "Hoofdstuk X:" prefix.
 */
export function formatLessonSectionTitle(
  lessonTitleNl: string | null | undefined,
  orderIndex: number
): string {
  const trimmed = (lessonTitleNl ?? "").trim();
  if (!trimmed) return `Les ${orderIndex}`;
  if (/^(les|hoofdstuk)\s+\d+/i.test(trimmed)) {
    return trimmed;
  }
  return `Les ${orderIndex}: ${trimmed}`;
}

/**
 * Decides whether a dictionary row should stack its Serto text onto a full-width
 * line beneath the Dutch/Latin text so synonym pairs and longer forms never truncate.
 */
export function shouldStackSertoRow(cleanedSerto: string): boolean {
  const trimmed = cleanedSerto.trim();
  if (!trimmed) return false;
  if (SERTO_SYNONYM_SEPARATOR_RE.test(trimmed)) return true;

  const baseOnly = trimmed.replace(/[\u0730-\u074A]/g, "");
  const parts = baseOnly.split(/\s+/).filter(Boolean);
  if (parts.length >= 2 && baseOnly.length > 13) return true;
  return baseOnly.length > 16;
}

/**
 * Maps gender codes to Dutch labels.
 */
export function formatGenderNl(gender?: string | null): string | null {
  if (!gender) return null;
  const normalized = gender.trim().toLowerCase();
  if (normalized === "m" || normalized === "masculine") return "Mannelijk";
  if (normalized === "f" || normalized === "feminine") return "Vrouwelijk";
  if (normalized === "pl" || normalized === "plural") return "Meervoud";
  return gender;
}

/**
 * Derives an honest Dutch word-type label from verified database attributes,
 * avoiding mislabeling multi-word expressions as nouns.
 */
export function formatWordTypeNl(
  word: {
    partOfSpeech?: string | null;
    suraytLat: string;
    gender?: string | null;
    pluralLat?: string | null;
  },
  hasConjugations: boolean
): string | null {
  const pos = (word.partOfSpeech ?? "").trim().toLowerCase();
  if (pos === "verb" || hasConjugations) {
    return "Werkwoord";
  }

  const hasNounGrammar = Boolean(word.gender?.trim() || word.pluralLat?.trim());
  if (hasNounGrammar) {
    return "Zelfstandig naamwoord";
  }

  const cleanedLat = cleanLatinDisplay(word.suraytLat);
  const primaryVariant = cleanedLat.split(/[,;/]/)[0]?.trim() ?? "";
  if (/\s+/.test(primaryVariant)) {
    return "Uitdrukking";
  }

  return null;
}

/**
 * Formats a word's CEFR level with subtle non-intrusive context when a learner
 * voluntarily opens a word above their active chapter's CEFR level.
 */
export function formatCefrContextNl(wordCefr: string, userCefr?: string | null): string {
  const wordCode = wordCefr.trim().toUpperCase();
  const userCode = (userCefr ?? "").trim().toUpperCase();
  const wordRank = CEFR_RANK[wordCode];
  const userRank = CEFR_RANK[userCode];

  if (wordRank && userRank && wordRank > userRank) {
    return `${wordCode} (boven jouw niveau ${userCode})`;
  }
  return wordCode || wordCefr;
}
