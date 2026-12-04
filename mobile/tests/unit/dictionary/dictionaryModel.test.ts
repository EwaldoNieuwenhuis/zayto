import type { DictionaryWordEntry } from "../../../src/core/db/repositories/WordRepository";
import {
  buildCachedDictionaryView,
  buildDictionaryFlatItems,
  computeDictionaryItemLayouts,
  computePreparedCounts,
  DICT_LAYOUT_HEIGHTS,
  filterPreparedEntries,
  formatCefrContextNl,
  formatGenderNl,
  formatLessonSectionTitle,
  formatWordTypeNl,
  isAlphabeticalSortMode,
  prepareDictionaryEntries,
  resolveAlphabetIndexFromY,
  shouldStackSertoRow,
} from "../../../src/features/dictionary/dictionaryModel";
import { SAMPLE_WORDS } from "../../fixtures/words.fixture";

function makeEntry(idx: number, overrides: Partial<DictionaryWordEntry> = {}): DictionaryWordEntry {
  const baseWord = SAMPLE_WORDS[idx % SAMPLE_WORDS.length];
  return {
    word: {
      ...baseWord,
      id: overrides.word?.id ?? `w_test_${idx}`,
      ...overrides.word,
    },
    lessonTitleNl: overrides.lessonTitleNl ?? "Les 1: Begroetingen",
    lessonOrderIndex: overrides.lessonOrderIndex === undefined ? 1 : overrides.lessonOrderIndex,
    lessons: overrides.lessons ?? [],
    learningState: overrides.learningState ?? "new",
    repetitions: overrides.repetitions ?? 0,
    hasConjugations: overrides.hasConjugations ?? false,
  };
}

describe("dictionaryModel", () => {
  const rawEntries: DictionaryWordEntry[] = [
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

  const prepared = prepareDictionaryEntries(rawEntries);

  test("filters prepared entries by Dutch, Latin Surayt, and Serto queries", () => {
    expect(filterPreparedEntries(prepared, "huis", "all").map((e) => e.entry.word.id)).toEqual([
      "w_bayto",
    ]);
    expect(filterPreparedEntries(prepared, "kotaw", "all").map((e) => e.entry.word.id)).toEqual([
      "w_kotaw",
    ]);
    expect(filterPreparedEntries(prepared, "ܒܝܬܐ", "all").map((e) => e.entry.word.id)).toEqual([
      "w_bayto",
    ]);
  });

  test("computes accurate live counts for all and learned filters", () => {
    expect(computePreparedCounts(prepared, "")).toEqual({
      all: 3,
      learned: 2,
    });

    expect(filterPreparedEntries(prepared, "", "learned").map((e) => e.entry.word.id)).toEqual([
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

  test("builds flat curriculum items with quick_links at index 0 and exact stickyHeaderIndices", () => {
    const result = buildDictionaryFlatItems(prepared, "curriculum", 2, true);
    expect(result.items[0]).toEqual({ type: "quick_links", key: "quick_links" });
    expect(result.stickyHeaderIndices).toEqual([1, 3, 5]);

    const firstHeader = result.items[1];
    expect(firstHeader.type).toBe("header");
    if (firstHeader.type === "header") {
      expect(firstHeader.title).toBe("Les 2: Thuis en familie");
      expect(firstHeader.subtitle).toBe("1 woord");
      expect(firstHeader.isActiveChapter).toBe(true);
    }
  });

  test("builds flat Surayt A-Z items with fast ASCII ordering and exact alphabetIndex offsets", () => {
    const result = buildDictionaryFlatItems(prepared, "az_surayt", 2, true);
    expect(result.items[0].type).toBe("quick_links");
    expect(result.stickyHeaderIndices).toEqual([1, 3, 5]);
    expect(result.alphabetIndex).toEqual([
      { letter: "A", displayTitle: "A", count: 1, listIndex: 1 },
      { letter: "B", displayTitle: "B", count: 1, listIndex: 3 },
      { letter: "K", displayTitle: "K", count: 1, listIndex: 5 },
    ]);
  });

  test("builds flat Dutch A-Z items sorted by Dutch translation and strips leading punctuation", () => {
    const withParens = prepareDictionaryEntries([
      ...rawEntries,
      makeEntry(3, {
        word: {
          ...SAMPLE_WORDS[0],
          id: "w_dat_wij",
          suraytLat: "d-ducrena",
          suraytLatSearch: "d-ducrena",
          translationNl: "(dat) wij terugkomen",
        },
      }),
    ]);

    const result = buildDictionaryFlatItems(withParens, "az_nl", 2, true);
    expect(result.alphabetIndex).toEqual([
      { letter: "D", displayTitle: "D", count: 2, listIndex: 1 },
      { letter: "H", displayTitle: "H", count: 1, listIndex: 4 },
      { letter: "S", displayTitle: "S", count: 1, listIndex: 6 },
    ]);
    const firstHeader = result.items[1];
    expect(firstHeader.type).toBe("header");
    if (firstHeader.type === "header") {
      expect(firstHeader.title).toBe("D");
      expect(firstHeader.letter).toBe("D");
    }
  });

  test("formats diacritic Surayt headers and # bucket labels clearly", () => {
    const special = prepareDictionaryEntries([
      makeEntry(0, {
        word: {
          ...SAMPLE_WORDS[0],
          id: "w_shlomo",
          suraytLat: "šlomo",
          suraytLatSearch: "slomo",
          translationNl: "hallo",
        },
      }),
      makeEntry(1, {
        word: {
          ...SAMPLE_WORDS[1],
          id: "w_suryoyo",
          suraytLat: "suryoyo",
          suraytLatSearch: "suryoyo",
          translationNl: "Syrisch",
        },
      }),
      makeEntry(2, {
        word: {
          ...SAMPLE_WORDS[2],
          id: "w_num",
          suraytLat: "100",
          suraytLatSearch: "100",
          translationNl: "honderd",
        },
      }),
    ]);

    const result = buildDictionaryFlatItems(special, "az_surayt", 1, false);
    expect(result.alphabetIndex).toEqual([
      { letter: "S", displayTitle: "S / Š", count: 2, listIndex: 0 },
      { letter: "#", displayTitle: "Overige tekens (#)", count: 1, listIndex: 3 },
    ]);
    expect(isAlphabeticalSortMode("az_nl")).toBe(true);
    expect(isAlphabeticalSortMode("az_surayt")).toBe(true);
    expect(isAlphabeticalSortMode("curriculum")).toBe(false);
  });

  test("computes deterministic O(N) prefix-sum layouts for FlatList getItemLayout", () => {
    const mixed = prepareDictionaryEntries([
      rawEntries[0],
      makeEntry(1, {
        word: {
          ...SAMPLE_WORDS[1],
          id: "w_stacked",
          suraytLat: "qasho, jedo",
          suraytLatSearch: "qasho, jedo",
          suraytSerto: "ܩܰܫܳܐ ܆ ܓ̰ܶܕܳܐ",
          translationNl: "grootvader",
        },
      }),
    ]);
    const flat = buildDictionaryFlatItems(mixed, "az_surayt", 1, true);
    const layouts = computeDictionaryItemLayouts(flat.items);

    expect(layouts.length).toBe(flat.items.length);
    expect(layouts[0]).toEqual({ length: DICT_LAYOUT_HEIGHTS.quickLinks, offset: 0 });
    expect(layouts[1]).toEqual({
      length: DICT_LAYOUT_HEIGHTS.header,
      offset: DICT_LAYOUT_HEIGHTS.quickLinks,
    });
    expect(layouts[2]).toEqual({
      length: DICT_LAYOUT_HEIGHTS.wordCompact,
      offset: DICT_LAYOUT_HEIGHTS.quickLinks + DICT_LAYOUT_HEIGHTS.header,
    });
    expect(layouts[4]).toEqual({
      length: DICT_LAYOUT_HEIGHTS.wordStacked,
      offset:
        DICT_LAYOUT_HEIGHTS.quickLinks +
        DICT_LAYOUT_HEIGHTS.header * 2 +
        DICT_LAYOUT_HEIGHTS.wordCompact,
    });
  });

  test("maps continuous rail touch coordinates cleanly and clamps boundaries", () => {
    expect(resolveAlphabetIndexFromY(0, 270, 27)).toBe(0);
    expect(resolveAlphabetIndexFromY(-20, 270, 27)).toBe(0);
    expect(resolveAlphabetIndexFromY(270, 270, 27)).toBe(26);
    expect(resolveAlphabetIndexFromY(400, 270, 27)).toBe(26);
    expect(resolveAlphabetIndexFromY(135, 270, 27)).toBe(13);
    expect(resolveAlphabetIndexFromY(50, 270, 0)).toBe(-1);
  });

  test("buildCachedDictionaryView returns matching flat items and prefix-sum layouts", () => {
    const cached = buildCachedDictionaryView(prepared, "az_nl", 1, true, false);
    expect(cached.itemLayouts.length).toBe(cached.flatResult.items.length);
    expect(cached.flatResult.alphabetIndex.map((a) => a.letter)).toEqual(["D", "H", "S"]);
  });

  test("preserves relevance order without section headers when isSearching is true", () => {
    const reversed = [prepared[2], prepared[1], prepared[0]];
    const result = buildDictionaryFlatItems(reversed, "az_surayt", 2, false, true);
    expect(result.stickyHeaderIndices).toEqual([]);
    expect(result.alphabetIndex).toEqual([]);
    expect(result.items.map((item) => item.key)).toEqual(["w_kotaw", "w_bayto", "w_almanoyo"]);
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

  test("derives honest Dutch word types and CEFR context labels", () => {
    expect(
      formatWordTypeNl(
        { partOfSpeech: "verb", suraytLat: "ḥoze", gender: null, pluralLat: null },
        false
      )
    ).toBe("Werkwoord");
    expect(
      formatWordTypeNl(
        { partOfSpeech: "noun", suraytLat: "gëd mëfṣoḥina", gender: null, pluralLat: null },
        false
      )
    ).toBe("Uitdrukking");
    expect(
      formatWordTypeNl(
        { partOfSpeech: "noun", suraytLat: "bayto", gender: "m", pluralLat: "bote" },
        false
      )
    ).toBe("Zelfstandig naamwoord");
    expect(
      formatWordTypeNl(
        { partOfSpeech: "noun", suraytLat: "towo", gender: null, pluralLat: null },
        false
      )
    ).toBeNull();

    expect(formatCefrContextNl("A2", "A1")).toBe("A2 (boven jouw niveau A1)");
    expect(formatCefrContextNl("A1", "A1")).toBe("A1");
    expect(formatCefrContextNl("A1", "A2")).toBe("A1");
    expect(formatCefrContextNl("A2", null)).toBe("A2");
  });

  test("switches 2,500 prepared entries between curriculum and A-Z rapidly without localeCompare", () => {
    const bulkRaw: DictionaryWordEntry[] = Array.from({ length: 2500 }, (_, i) =>
      makeEntry(i, {
        word: {
          ...SAMPLE_WORDS[i % SAMPLE_WORDS.length],
          id: `w_bulk_${i}`,
          suraytLat: `${String.fromCharCode(97 + (i % 26))}word${i}`,
          suraytLatSearch: `${String.fromCharCode(97 + (i % 26))}word${i}`,
        },
        lessonOrderIndex: (i % 24) + 1,
        learningState: i % 5 === 0 ? "learning" : "new",
      })
    );

    const bulkPrepared = prepareDictionaryEntries(bulkRaw);
    const start = Date.now();
    const azResult = buildDictionaryFlatItems(bulkPrepared, "az_nl", 1, true);
    const learnedOnly = filterPreparedEntries(bulkPrepared, "", "learned");
    const currResult = buildDictionaryFlatItems(learnedOnly, "curriculum", 1, true);
    const elapsedMs = Date.now() - start;

    expect(azResult.items.length).toBeGreaterThan(2500);
    expect(currResult.items.length).toBeGreaterThan(500);
    expect(elapsedMs).toBeLessThan(150);
  });
});
