import type { DictionaryWordEntry } from "../../core/db/repositories/WordRepository";

export type DictionaryFilter = "all" | "learned";
export type DictionarySortMode = "curriculum" | "az";

export interface DictionarySection {
  key: string;
  title: string;
  subtitle: string;
  isActiveChapter?: boolean;
  data: DictionaryWordEntry[];
}

export interface DictionaryCounts {
  all: number;
  learned: number;
}

export interface AlphabetIndexEntry {
  letter: string;
  sectionIndex: number;
}

export const DICTIONARY_SEARCH_EXAMPLES = ["huis", "slomo", "bayto"] as const;

const SERTO_SYNONYM_SEPARATOR_RE = /[,;܆/]/;

function matchesQuery(entry: DictionaryWordEntry, cleanQuery: string): boolean {
  if (!cleanQuery) return true;
  const { word } = entry;
  return (
    word.suraytLatSearch.toLowerCase().includes(cleanQuery) ||
    word.suraytLat.toLowerCase().includes(cleanQuery) ||
    word.suraytSerto.includes(cleanQuery) ||
    word.suraytSertoUnvocalized.includes(cleanQuery) ||
    word.translationNl.toLowerCase().includes(cleanQuery) ||
    word.translationEn.toLowerCase().includes(cleanQuery) ||
    word.translationDe.toLowerCase().includes(cleanQuery) ||
    (word.rootRadicals ? word.rootRadicals.toLowerCase().includes(cleanQuery) : false)
  );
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

  // Strip Syriac combining vowel/diacritic marks (U+0730..U+074A) to count base letters
  const baseOnly = trimmed.replace(/[\u0730-\u074A]/g, "");
  const parts = baseOnly.split(/\s+/).filter(Boolean);
  if (parts.length >= 2 && baseOnly.length > 13) return true;
  return baseOnly.length > 16;
}

/**
 * Filters dictionary entries by search query (Dutch, Latin Surayt, or Serto)
 * and active filter ("all" or "learned").
 */
export function filterDictionaryEntries(
  entries: DictionaryWordEntry[],
  query: string,
  filter: DictionaryFilter
): DictionaryWordEntry[] {
  const cleanQuery = query.trim().toLowerCase();
  return entries.filter((entry) => {
    if (!matchesQuery(entry, cleanQuery)) return false;
    if (filter === "learned") return isLearnedEntry(entry);
    return true;
  });
}

/**
 * Computes exact live counts for "all" and "learned" based on the current search query.
 */
export function computeDictionaryCounts(
  entries: DictionaryWordEntry[],
  query: string
): DictionaryCounts {
  const cleanQuery = query.trim().toLowerCase();
  let all = 0;
  let learned = 0;

  for (const entry of entries) {
    if (!matchesQuery(entry, cleanQuery)) continue;
    all += 1;
    if (isLearnedEntry(entry)) learned += 1;
  }

  return { all, learned };
}

function getAlphabetBucket(entry: DictionaryWordEntry): string {
  const raw = (entry.word.suraytLatSearch || entry.word.suraytLat || "").trim();
  const normalized = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
  const firstChar = normalized.charAt(0);
  return /^[A-Z]$/.test(firstChar) ? firstChar : "#";
}

/**
 * Groups dictionary entries into sections by curriculum chapter (active chapter first)
 * or alphabetically (A-Z).
 */
export function buildDictionarySections(
  entries: DictionaryWordEntry[],
  sortMode: DictionarySortMode,
  activeLessonOrderIndex: number | null
): DictionarySection[] {
  if (entries.length === 0) return [];

  if (sortMode === "az") {
    const sorted = [...entries].sort((a, b) =>
      a.word.suraytLatSearch.localeCompare(b.word.suraytLatSearch, "nl", { sensitivity: "base" })
    );
    const groups = new Map<string, DictionaryWordEntry[]>();
    for (const entry of sorted) {
      const letter = getAlphabetBucket(entry);
      const list = groups.get(letter) ?? [];
      list.push(entry);
      groups.set(letter, list);
    }

    return Array.from(groups.entries())
      .sort(([a], [b]) => {
        if (a === "#") return 1;
        if (b === "#") return -1;
        return a.localeCompare(b);
      })
      .map(([letter, data]) => ({
        key: `az_${letter}`,
        title: letter,
        subtitle: formatWordCountLabel(data.length),
        data,
      }));
  }

  const lessonGroups = new Map<
    number,
    { titleNl: string | null; orderIndex: number; data: DictionaryWordEntry[] }
  >();
  const unassigned: DictionaryWordEntry[] = [];

  for (const entry of entries) {
    if (entry.lessonOrderIndex !== null) {
      const existing = lessonGroups.get(entry.lessonOrderIndex);
      if (existing) {
        existing.data.push(entry);
      } else {
        lessonGroups.set(entry.lessonOrderIndex, {
          titleNl: entry.lessonTitleNl,
          orderIndex: entry.lessonOrderIndex,
          data: [entry],
        });
      }
    } else {
      unassigned.push(entry);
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

  const sections: DictionarySection[] = orderedGroups.map((group) => {
    const isActive =
      activeLessonOrderIndex !== null && group.orderIndex === activeLessonOrderIndex;
    return {
      key: `lesson_${group.orderIndex}`,
      title: formatLessonSectionTitle(group.titleNl, group.orderIndex),
      subtitle: formatWordCountLabel(group.data.length),
      isActiveChapter: isActive,
      data: group.data,
    };
  });

  if (unassigned.length > 0) {
    sections.push({
      key: "lesson_other",
      title: "Overige woorden",
      subtitle: formatWordCountLabel(unassigned.length),
      data: unassigned,
    });
  }

  return sections;
}

/**
 * Extracts quick-jump A-Z index items from alphabetically grouped sections.
 */
export function extractAlphabetIndex(sections: DictionarySection[]): AlphabetIndexEntry[] {
  return sections
    .map((section, sectionIndex) => ({
      letter: section.title,
      sectionIndex,
    }))
    .filter((item) => item.letter.length === 1);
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
