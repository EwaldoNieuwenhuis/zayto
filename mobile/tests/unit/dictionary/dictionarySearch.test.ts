import type { DictionaryWordEntry } from "../../../src/core/db/repositories/WordRepository";
import {
  computePreparedCounts,
  filterPreparedEntries,
  prepareDictionaryEntries,
} from "../../../src/features/dictionary/dictionaryModel";
import {
  normalizeSearchText,
  normalizeSertoSearch,
} from "../../../src/features/dictionary/dictionarySearch";
import { SAMPLE_WORDS } from "../../fixtures/words.fixture";

function makeWordEntry(
  id: string,
  overrides: {
    suraytLat: string;
    suraytLatSearch?: string;
    suraytSerto?: string;
    suraytSertoUnvocalized?: string;
    translationNl: string;
    learningState?: "new" | "learning" | "mastered";
  }
): DictionaryWordEntry {
  const base = SAMPLE_WORDS[0];
  return {
    word: {
      ...base,
      id,
      suraytLat: overrides.suraytLat,
      suraytLatSearch: overrides.suraytLatSearch ?? overrides.suraytLat.toLowerCase(),
      suraytSerto: overrides.suraytSerto ?? "",
      suraytSertoUnvocalized: overrides.suraytSertoUnvocalized ?? "",
      translationNl: overrides.translationNl,
    },
    lessonTitleNl: "Les 1: Test",
    lessonOrderIndex: 1,
    lessons: [],
    learningState: overrides.learningState ?? "new",
    repetitions: overrides.learningState && overrides.learningState !== "new" ? 2 : 0,
    hasConjugations: false,
  };
}

describe("dictionarySearch", () => {
  const catalog = prepareDictionaryEntries([
    makeWordEntry("w_abxu", {
      suraytLat: "abxu",
      translationNl: "in jullie (voorzetsel b- + aangehecht lidwoord) (mv.)",
    }),
    makeWordEntry("w_acli", {
      suraytLat: "acli",
      translationNl: "op mij, bij mij (voorzetsel cal + aangehecht lidwoord)",
    }),
    makeWordEntry("w_adno", {
      suraytLat: "aḏno",
      suraytLatSearch: "adno adhno",
      suraytSerto: "ܐܰܕ݂ܢܳܐ",
      suraytSertoUnvocalized: "ܐܕܢܐ",
      translationNl: "oor",
      learningState: "learning",
    }),
    makeWordEntry("w_oorpijn", {
      suraytLat: "nqoro di aḏno",
      suraytLatSearch: "nqoro di adno nqoro di adhno",
      translationNl: "oorpijn",
    }),
    makeWordEntry("w_oorbellen", {
      suraytLat: "marwoḏe",
      suraytLatSearch: "marwode marwodhe",
      translationNl: "oorbellen",
    }),
    makeWordEntry("w_spoorlijn", {
      suraytLat: "darbo du tren",
      translationNl: "spoorlijn",
    }),
    makeWordEntry("w_een", {
      suraytLat: "ḥa",
      suraytLatSearch: "ha",
      translationNl: "één",
    }),
    makeWordEntry("w_voor", {
      suraytLat: "meqëm",
      suraytLatSearch: "meqem",
      translationNl: "vroeger, vóór",
    }),
    makeWordEntry("w_skien", {
      suraytLat: "šyoro",
      suraytLatSearch: "syoro shyoro",
      translationNl: "skiën",
    }),
    makeWordEntry("w_bayto", {
      suraytLat: "bayto",
      suraytSerto: "ܒܰܝܬܳܐ",
      suraytSertoUnvocalized: "ܒܝܬܐ",
      translationNl: "huis",
      learningState: "mastered",
    }),
    makeWordEntry("w_ziekenhuis", {
      suraytLat: "xastaxana",
      translationNl: "ziekenhuis",
    }),
    makeWordEntry("w_babo", {
      suraytLat: "babo",
      translationNl: "vader",
    }),
    makeWordEntry("w_cammo", {
      suraytLat: "cammo",
      translationNl: "oom (vaderskant)",
    }),
    makeWordEntry("w_camto", {
      suraytLat: "camṯo",
      suraytLatSearch: "camto camtho",
      translationNl: "tante (vaderskant",
    }),
    makeWordEntry("w_slomo", {
      suraytLat: "šlomo",
      suraytLatSearch: "slomo shlomo",
      suraytSerto: "ܫܠܳܡܳܐ",
      suraytSertoUnvocalized: "ܫܠܡܐ",
      translationNl: "hallo (begroetingsformule)",
    }),
  ]);

  test("normalizes accents, curly apostrophes, Cyrillic homoglyphs, and Serto vowels", () => {
    expect(normalizeSearchText("Één, vóór & skiën")).toBe("een, voor & skien");
    expect(normalizeSearchText("foto’s")).toBe("foto's");
    expect(normalizeSearchText("t\u0435st")).toBe("test");
    expect(normalizeSertoSearch("ܒܰܝܬܳܐ")).toBe("ܒܝܬܐ");
    expect(normalizeSertoSearch("ܒܰܝܬܳܐ (ܐܬܹ)")).toBe("ܒܝܬܐ");
  });

  test("ranks exact match 'oor' first and excludes parenthetical 'voorzetsel' and 'spoorlijn'", () => {
    const ids = filterPreparedEntries(catalog, "oor", "all").map((item) => item.entry.word.id);
    expect(ids).toEqual(["w_adno", "w_oorpijn", "w_oorbellen"]);
  });

  test("matches Dutch diacritics and Surayt Latin variants transparently", () => {
    expect(filterPreparedEntries(catalog, "een", "all")[0]?.entry.word.id).toBe("w_een");
    expect(filterPreparedEntries(catalog, "voor", "all")[0]?.entry.word.id).toBe("w_voor");
    expect(filterPreparedEntries(catalog, "skien", "all")[0]?.entry.word.id).toBe("w_skien");
    expect(filterPreparedEntries(catalog, "adno", "all")[0]?.entry.word.id).toBe("w_adno");
    expect(filterPreparedEntries(catalog, "aḏno", "all")[0]?.entry.word.id).toBe("w_adno");
    expect(filterPreparedEntries(catalog, "slomo", "all")[0]?.entry.word.id).toBe("w_slomo");
    expect(filterPreparedEntries(catalog, "shlomo", "all")[0]?.entry.word.id).toBe("w_slomo");
  });

  test("matches both vocalized and unvocalized Serto queries", () => {
    expect(filterPreparedEntries(catalog, "ܒܝܬܐ", "all")[0]?.entry.word.id).toBe("w_bayto");
    expect(filterPreparedEntries(catalog, "ܒܰܝܬܳܐ", "all")[0]?.entry.word.id).toBe("w_bayto");
    expect(filterPreparedEntries(catalog, "ܫܠܳܡܳܐ", "all")[0]?.entry.word.id).toBe("w_slomo");
  });

  test("supports multi-word Dutch queries and semantic parenthetical notes on word boundaries", () => {
    expect(filterPreparedEntries(catalog, "op mij", "all")[0]?.entry.word.id).toBe("w_acli");

    const vaderIds = filterPreparedEntries(catalog, "vader", "all").map(
      (item) => item.entry.word.id
    );
    expect(vaderIds[0]).toBe("w_babo");
    expect(vaderIds).toContain("w_cammo");
    expect(vaderIds).toContain("w_camto");
  });

  test("ranks exact match ahead of compound substring matches for 4+ char queries", () => {
    const huisIds = filterPreparedEntries(catalog, "huis", "all").map(
      (item) => item.entry.word.id
    );
    expect(huisIds).toEqual(["w_bayto", "w_ziekenhuis"]);
  });

  test("falls back to 1-character typo tolerance only when strict matching yields zero results", () => {
    const typoIds = filterPreparedEntries(catalog, "baito", "all").map(
      (item) => item.entry.word.id
    );
    expect(typoIds).toEqual(["w_bayto"]);
    expect(computePreparedCounts(catalog, "baito")).toEqual({ all: 1, learned: 1 });
  });

  test("searches 2,500 prepared entries with ranking under 50ms", () => {
    const bulkRaw: DictionaryWordEntry[] = Array.from({ length: 2500 }, (_, i) =>
      makeWordEntry(`w_perf_${i}`, {
        suraytLat: i === 2499 ? "aḏno" : `word${i}`,
        suraytLatSearch: i === 2499 ? "adno adhno" : `word${i}`,
        translationNl:
          i === 2499
            ? "oor"
            : i % 5 === 0
              ? `item ${i} (voorzetsel b- + aangehecht lidwoord)`
              : `betekenis ${i}`,
      })
    );
    const bulkPrepared = prepareDictionaryEntries(bulkRaw);

    const start = Date.now();
    const hits = filterPreparedEntries(bulkPrepared, "oor", "all");
    const elapsedMs = Date.now() - start;

    expect(hits.map((h) => h.entry.word.id)).toEqual(["w_perf_2499"]);
    expect(elapsedMs).toBeLessThan(50);
  });
});
