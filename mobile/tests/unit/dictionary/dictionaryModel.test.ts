import type { DictionaryWordEntry } from "../../../src/core/db/repositories/WordRepository";
import {
  buildDictionarySections,
  computeDictionaryCounts,
  extractAlphabetIndex,
  filterDictionaryEntries,
  formatGenderNl,
  formatLessonSectionTitle,
  shouldStackSertoRow,
} from "../../../src/features/dictionary/dictionaryModel";
import { SAMPLE_WORDS } from "../../fixtures/words.fixture";

function makeEntry(
  idx: number,
  overrides: Partial<DictionaryWordEntry> = {}
): DictionaryWordEntry {
  const baseWord = SAMPLE_WORDS[idx % SAMPLE_WORDS.length];
  return {
    word: {
      ...baseWord,
      id: overrides.word?.id ?? `w_test_${idx}`,
      ...overrides.word,
    },
    lessonTitleNl: overrides.lessonTitleNl ?? "Les 1: Begroetingen",
    lessonOrderIndex: overrides.lessonOrderIndex === undefined ? 1 : overrides.lessonOrderIndex,
    learningState: overrides.learningState ?? "new",
    repetitions: overrides.repetitions ?? 0,
    hasConjugations: overrides.hasConjugations ?? false,
  };
}

describe("dictionaryModel", () => {
  const entries: DictionaryWordEntry[] = [
    makeEntry(0, {
      word: {
        ...SAMPLE_WORDS[0],
        id: "w_almanoyo",
        suraytLat: "Almanoyo",
        suraytLatSearch: "almanoyo",
        suraytSerto: "ܐܰܠܡܳܢܳܝܳܐ",
        suraytSertoUnvocalized: "ܐܠܡܢܝܐ",
        translationNl: "Duits",
      },
      lessonTitleNl: "Les 3: Landen en talen",
      lessonOrderIndex: 3,
      learningState: "new",
      repetitions: 0,
      hasConjugations: false,
    }),
    makeEntry(1, {
      word: {
        ...SAMPLE_WORDS[1],
        id: "w_bayto",
        suraytLat: "bayto",
        suraytLatSearch: "bayto",
        suraytSerto: "ܒܰܝܬܳܐ",
        suraytSertoUnvocalized: "ܒܝܬܐ",
        translationNl: "huis",
      },
      lessonTitleNl: "Thuis en familie",
      lessonOrderIndex: 2,
      learningState: "learning",
      repetitions: 2,
      hasConjugations: false,
    }),
    makeEntry(2, {
      word: {
        ...SAMPLE_WORDS[2],
        id: "w_kotaw",
        suraytLat: "koṯaw",
        suraytLatSearch: "kotaw",
        suraytSerto: "ܟܳܬ݂ܰܘ",
        suraytSertoUnvocalized: "ܟܬܘ",
        translationNl: "schrijven",
      },
      lessonTitleNl: "Les 1: Dagelijkse acties",
      lessonOrderIndex: 1,
      learningState: "mastered",
      repetitions: 6,
      hasConjugations: true,
    }),
  ];

  test("filters by Dutch, Latin Surayt, and Serto queries", () => {
    expect(filterDictionaryEntries(entries, "huis", "all").map((e) => e.word.id)).toEqual([
      "w_bayto",
    ]);
    expect(filterDictionaryEntries(entries, "kotaw", "all").map((e) => e.word.id)).toEqual([
      "w_kotaw",
    ]);
    expect(filterDictionaryEntries(entries, "ܒܝܬܐ", "all").map((e) => e.word.id)).toEqual([
      "w_bayto",
    ]);
  });

  test("computes accurate live counts for all and learned filters", () => {
    expect(computeDictionaryCounts(entries, "")).toEqual({
      all: 3,
      learned: 2,
    });

    expect(filterDictionaryEntries(entries, "", "learned").map((e) => e.word.id)).toEqual([
      "w_bayto",
      "w_kotaw",
    ]);
  });

  test("formats lesson titles without duplicating Les/Hoofdstuk prefixes", () => {
    expect(formatLessonSectionTitle("Les 1: Alfabet I", 1)).toBe("Les 1: Alfabet I");
    expect(formatLessonSectionTitle("Hoofdstuk 4: Familie", 4)).toBe("Hoofdstuk 4: Familie");
    expect(formatLessonSectionTitle("Thuis en familie", 2)).toBe("Les 2: Thuis en familie");
    expect(formatLessonSectionTitle(null, 5)).toBe("Les 5");
  });

  test("groups by curriculum with active chapter elevated and consistent word counts", () => {
    const sections = buildDictionarySections(entries, "curriculum", 2);
    expect(sections.map((s) => s.key)).toEqual(["lesson_2", "lesson_1", "lesson_3"]);
    expect(sections[0].title).toBe("Les 2: Thuis en familie");
    expect(sections[0].subtitle).toBe("1 woord");
    expect(sections[0].isActiveChapter).toBe(true);
    expect(sections[1].title).toBe("Les 1: Dagelijkse acties");
    expect(sections[1].isActiveChapter).toBe(false);
  });

  test("groups alphabetically and extracts A-Z quick-jump index", () => {
    const sections = buildDictionarySections(entries, "az", 2);
    expect(sections.map((s) => s.title)).toEqual(["A", "B", "K"]);
    expect(extractAlphabetIndex(sections)).toEqual([
      { letter: "A", sectionIndex: 0 },
      { letter: "B", sectionIndex: 1 },
      { letter: "K", sectionIndex: 2 },
    ]);
  });

  test("detects when Serto rows should stack to prevent ellipsis truncation", () => {
    expect(shouldStackSertoRow("ܒܰܝܬܳܐ")).toBe(false);
    expect(shouldStackSertoRow("ܐܰܠܡܳܢܳܝܳܐ")).toBe(false);
    expect(shouldStackSertoRow("ܩܰܫܳܐ ܆ ܓ̰ܶܕܳܐ")).toBe(true);
    expect(shouldStackSertoRow("ܡܶܠܬ݂ܳܐ, ܟܰܒܪܳܐ")).toBe(true);
  });

  test("formats gender labels cleanly", () => {
    expect(formatGenderNl("m")).toBe("Mannelijk");
    expect(formatGenderNl("f")).toBe("Vrouwelijk");
    expect(formatGenderNl(null)).toBeNull();
  });
});
