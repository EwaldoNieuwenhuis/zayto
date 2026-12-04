import type { DictionaryWordEntry } from "../../core/db/repositories/WordRepository";
import { cleanLatinDisplay, cleanSertoDisplay } from "../../engine/suraytLinguistics";
import { padSertoText } from "../../theme/typography";
import {
  buildDictionarySearchIndex,
  DictionarySearchIndex,
  rankSearchMatches,
} from "./dictionarySearch";

export type DictionaryFilter = "all" | "learned";
export type DictionarySortMode = "curriculum" | "az";

export interface PreparedDictionaryEntry {
  entry: DictionaryWordEntry;
  displaySerto: string;
  displayLatin: string;
  isStacked: boolean;
  sortKey: string;
  alphabetBucket: string;
  searchIndex: DictionarySearchIndex;
  primaryNlLength: number;
}

export type DictionaryListItem =
  | { type: "quick_links"; key: string }
  | {
      type: "header";
      key: string;
      title: string;
      subtitle: string;
      isActiveChapter?: boolean;
    }
  | {
      type: "word";
      key: string;
      item: PreparedDictionaryEntry;
    };

export interface AlphabetIndexEntry {
  letter: string;
  listIndex: number;
}

export interface DictionaryFlatResult {
  items: DictionaryListItem[];
  stickyHeaderIndices: number[];
  alphabetIndex: AlphabetIndexEntry[];
}

export interface DictionaryCounts {
  all: number;
  learned: number;
}

export const DICTIONARY_SEARCH_EXAMPLES = ["huis", "slomo", "bayto"] as const;

const SERTO_SYNONYM_SEPARATOR_RE = /[,;܆/]/;

function normalizeAsciiSortKey(raw: string): string {
  return raw
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function isLearnedEntry(entry: DictionaryWordEntry): boolean {
  return entry.learningState === "learning" || entry.learningState === "mastered";
}

function formatWordCountLabel(count: number): string {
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
 * Precomputes display strings, stacking flags, ASCII sort keys, alphabet buckets,
 * and search haystacks once per catalog load so sort/filter switches and row renders
 * perform zero regex or Intl.Collator work.
 */
export function prepareDictionaryEntries(
  entries: DictionaryWordEntry[]
): PreparedDictionaryEntry[] {
  return entries.map((entry) => {
    const { word } = entry;
    const cleanedSerto = cleanSertoDisplay(word.suraytSerto);
    const displaySerto = padSertoText(cleanedSerto);
    const displayLatin = cleanLatinDisplay(word.suraytLat);
    const isStacked = shouldStackSertoRow(cleanedSerto);
    const sortKey = normalizeAsciiSortKey(word.suraytLatSearch || word.suraytLat || "");
    const firstChar = sortKey.charAt(0).toUpperCase();
    const alphabetBucket = firstChar >= "A" && firstChar <= "Z" ? firstChar : "#";
    const searchIndex = buildDictionarySearchIndex(word);
    const primaryNlLength = searchIndex.nlPrimary.length || word.translationNl.length;

    return {
      entry,
      displaySerto,
      displayLatin,
      isStacked,
      sortKey,
      alphabetBucket,
      searchIndex,
      primaryNlLength,
    };
  });
}

const getEntrySearchIndex = (item: PreparedDictionaryEntry): DictionarySearchIndex =>
  item.searchIndex;
const getEntrySortKey = (item: PreparedDictionaryEntry): string => item.sortKey;
const getEntryPrimaryLength = (item: PreparedDictionaryEntry): number => item.primaryNlLength;

/**
 * Filters and ranks prepared dictionary entries by search query and active filter ("all" or "learned").
 * When a search query is active, results are returned in descending relevance order.
 */
export function filterPreparedEntries(
  items: PreparedDictionaryEntry[],
  query: string,
  filter: DictionaryFilter
): PreparedDictionaryEntry[] {
  const hasQuery = query.trim().length > 0;
  if (!hasQuery && filter === "all") return items;

  const matched = hasQuery
    ? rankSearchMatches(
        items,
        getEntrySearchIndex,
        getEntrySortKey,
        getEntryPrimaryLength,
        query
      )
    : items;

  if (filter !== "learned") return matched;

  const result: PreparedDictionaryEntry[] = [];
  for (let i = 0; i < matched.length; i += 1) {
    if (isLearnedEntry(matched[i].entry)) {
      result.push(matched[i]);
    }
  }
  return result;
}

/**
 * Computes exact live counts for "all" and "learned" based on the current search query.
 */
export function computePreparedCounts(
  items: PreparedDictionaryEntry[],
  query: string
): DictionaryCounts {
  const matched = query.trim().length > 0
    ? rankSearchMatches(
        items,
        getEntrySearchIndex,
        getEntrySortKey,
        getEntryPrimaryLength,
        query
      )
    : items;

  let learned = 0;
  for (let i = 0; i < matched.length; i += 1) {
    if (isLearnedEntry(matched[i].entry)) learned += 1;
  }

  return { all: matched.length, learned };
}

/**
 * Builds a flat FlatList data array with exact stickyHeaderIndices and A-Z quick-jump
 * indices in O(N log N) using fast binary ASCII key comparisons (zero localeCompare calls).
 * During active search, preserves incoming relevance order as a flat list without re-grouping.
 */
export function buildDictionaryFlatItems(
  entries: PreparedDictionaryEntry[],
  sortMode: DictionarySortMode,
  activeLessonOrderIndex: number | null,
  includeQuickLinks: boolean,
  isSearching = false
): DictionaryFlatResult {
  if (entries.length === 0) {
    return { items: [], stickyHeaderIndices: [], alphabetIndex: [] };
  }

  if (isSearching) {
    const searchItems: DictionaryListItem[] = new Array(entries.length);
    for (let i = 0; i < entries.length; i += 1) {
      const prepared = entries[i];
      searchItems[i] = {
        type: "word",
        key: prepared.entry.word.id,
        item: prepared,
      };
    }
    return { items: searchItems, stickyHeaderIndices: [], alphabetIndex: [] };
  }

  const items: DictionaryListItem[] = [];
  const stickyHeaderIndices: number[] = [];
  const alphabetIndex: AlphabetIndexEntry[] = [];

  if (includeQuickLinks) {
    items.push({ type: "quick_links", key: "quick_links" });
  }

  if (sortMode === "az") {
    const sorted = entries.slice().sort((a, b) => {
      if (a.sortKey < b.sortKey) return -1;
      if (a.sortKey > b.sortKey) return 1;
      return 0;
    });

    const groups = new Map<string, PreparedDictionaryEntry[]>();
    for (let i = 0; i < sorted.length; i += 1) {
      const item = sorted[i];
      const bucket = item.alphabetBucket;
      let list = groups.get(bucket);
      if (!list) {
        list = [];
        groups.set(bucket, list);
      }
      list.push(item);
    }

    const orderedBuckets = Array.from(groups.keys()).sort((a, b) => {
      if (a === "#") return 1;
      if (b === "#") return -1;
      return a < b ? -1 : a > b ? 1 : 0;
    });

    for (let b = 0; b < orderedBuckets.length; b += 1) {
      const letter = orderedBuckets[b];
      const bucketItems = groups.get(letter)!;
      const headerIdx = items.length;
      stickyHeaderIndices.push(headerIdx);
      if (letter.length === 1) {
        alphabetIndex.push({ letter, listIndex: headerIdx });
      }
      items.push({
        type: "header",
        key: `az_${letter}`,
        title: letter,
        subtitle: formatWordCountLabel(bucketItems.length),
      });
      for (let j = 0; j < bucketItems.length; j += 1) {
        const prepared = bucketItems[j];
        items.push({
          type: "word",
          key: prepared.entry.word.id,
          item: prepared,
        });
      }
    }

    return { items, stickyHeaderIndices, alphabetIndex };
  }

  // Curriculum grouping: group by lesson orderIndex, elevating active chapter to the top
  const lessonGroups = new Map<
    number,
    { titleNl: string | null; orderIndex: number; data: PreparedDictionaryEntry[] }
  >();
  const unassigned: PreparedDictionaryEntry[] = [];

  for (let i = 0; i < entries.length; i += 1) {
    const prepared = entries[i];
    const order = prepared.entry.lessonOrderIndex;
    if (order !== null) {
      const existing = lessonGroups.get(order);
      if (existing) {
        existing.data.push(prepared);
      } else {
        lessonGroups.set(order, {
          titleNl: prepared.entry.lessonTitleNl,
          orderIndex: order,
          data: [prepared],
        });
      }
    } else {
      unassigned.push(prepared);
    }
  }

  const orderedGroups = Array.from(lessonGroups.values()).sort((a, b) => {
    if (activeLessonOrderIndex !== null) {
      if (a.orderIndex === activeLessonOrderIndex && b.orderIndex !== activeLessonOrderIndex) {
        return -1;
      }
      if (b.orderIndex === activeLessonOrderIndex && a.orderIndex !== activeLessonOrderIndex) {
        return 1;
      }
    }
    return a.orderIndex - b.orderIndex;
  });

  for (let g = 0; g < orderedGroups.length; g += 1) {
    const group = orderedGroups[g];
    const isActive =
      activeLessonOrderIndex !== null && group.orderIndex === activeLessonOrderIndex;
    stickyHeaderIndices.push(items.length);
    items.push({
      type: "header",
      key: `lesson_${group.orderIndex}`,
      title: formatLessonSectionTitle(group.titleNl, group.orderIndex),
      subtitle: formatWordCountLabel(group.data.length),
      isActiveChapter: isActive,
    });
    for (let j = 0; j < group.data.length; j += 1) {
      const prepared = group.data[j];
      items.push({
        type: "word",
        key: prepared.entry.word.id,
        item: prepared,
      });
    }
  }

  if (unassigned.length > 0) {
    stickyHeaderIndices.push(items.length);
    items.push({
      type: "header",
      key: "lesson_other",
      title: "Overige woorden",
      subtitle: formatWordCountLabel(unassigned.length),
    });
    for (let j = 0; j < unassigned.length; j += 1) {
      const prepared = unassigned[j];
      items.push({
        type: "word",
        key: prepared.entry.word.id,
        item: prepared,
      });
    }
  }

  return { items, stickyHeaderIndices, alphabetIndex };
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

const CEFR_RANK: Record<string, number> = {
  A1: 1,
  A2: 2,
  B1: 3,
  B2: 4,
  C1: 5,
  C2: 6,
};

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
