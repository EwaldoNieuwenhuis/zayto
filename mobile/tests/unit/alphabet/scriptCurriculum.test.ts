import { AlphabetLetterItem, AlphabetVowelItem } from "../../../src/core/db/repositories";
import { formatVowelCarrierSerto } from "../../../src/features/alphabet/engine/alphabetQuiz";
import {
  buildScriptLessonDeck,
  resolveScriptPhaseSummary,
  SCRIPT_LESSONS,
} from "../../../src/features/alphabet/engine/scriptCurriculum";

const EXTENDED_ORDERS = new Set([3, 5, 6, 8, 12, 17, 24, 29, 31]);

function buildMockLetters(): AlphabetLetterItem[] {
  return Array.from({ length: 31 }, (_, idx) => {
    const order = idx + 1;
    const isExtended = EXTENDED_ORDERS.has(order);
    const baseChar = String.fromCharCode(0x0710 + (idx % 22));
    return {
      id: `alpha_${String(order).padStart(2, "0")}`,
      orderSyriac: order,
      orderLatin: order,
      nameLat: `Letter${order}`,
      latinChar: `c${order}`,
      latinUpper: `C${order}`,
      phoneticValue: `p${order}`,
      sertoIsolated: isExtended ? `${baseChar}\u0742` : baseChar,
      sertoInitial: `${baseChar}\u0640`,
      sertoMedial: `\u0640${baseChar}\u0640`,
      sertoFinal: `\u0640${baseChar}`,
      joiningType: order % 4 === 0 ? "right_only" : "dual",
      exampleInitialSerto: "",
      exampleMedialSerto: "",
      exampleFinalSerto: "",
      isBegadkefat: isExtended,
      begadkefatExamples: [],
      pronunciationNoteNl: `Uitleg voor letter ${order}.`,
      examples: [],
      audioUrl: isExtended ? null : `https://textbook.surayt.com/files/${14200 + order}.mp3`,
      audioAltUrl: null,
      audioVerified: !isExtended,
      audioKind: isExtended ? "example_word" : "letter_name",
      audioExampleLabel: "",
    };
  });
}

function buildMockVowels(): AlphabetVowelItem[] {
  return [
    {
      id: "vowel_surayt_06",
      orderIndex: 6,
      system: "surayt",
      nameLat: "Ftoḥo",
      latinValue: "a",
      symbolSerto: "\u0730",
      position: "above",
      isShort: false,
      explanationNl: "Klinkt als a.",
      examples: [],
      audioUrl: null,
      audioAltUrl: null,
      audioVerified: false,
    },
    {
      id: "vowel_surayt_07",
      orderIndex: 7,
      system: "surayt",
      nameLat: "Zqofo",
      latinValue: "o",
      symbolSerto: "\u0733",
      position: "above",
      isShort: false,
      explanationNl: "Klinkt als o.",
      examples: [],
      audioUrl: null,
      audioAltUrl: null,
      audioVerified: false,
    },
    {
      id: "vowel_surayt_08",
      orderIndex: 8,
      system: "surayt",
      nameLat: "Rboṣo",
      latinValue: "e",
      symbolSerto: "\u0736",
      position: "above",
      isShort: false,
      explanationNl: "Klinkt als e.",
      examples: [],
      audioUrl: null,
      audioAltUrl: null,
      audioVerified: false,
    },
    {
      id: "vowel_surayt_10",
      orderIndex: 10,
      system: "surayt",
      nameLat: "Rboṣo karyo",
      latinValue: "ë",
      symbolSerto: "\u0737",
      position: "below",
      isShort: true,
      explanationNl: "Korte schwa.",
      examples: [],
      audioUrl: null,
      audioAltUrl: null,
      audioVerified: false,
    },
    {
      id: "vowel_letter_11",
      orderIndex: 11,
      system: "surayt",
      nameLat: "Ḥboṣo",
      latinValue: "i",
      symbolSerto: "ܝ",
      position: "letter",
      isShort: false,
      explanationNl: "Klinkt als i.",
      examples: [],
      audioUrl: null,
      audioAltUrl: null,
      audioVerified: false,
    },
  ];
}

describe("scriptCurriculum", () => {
  test("partitions all 22 classical letters cleanly across lessons 1-3 and 9 variants in lesson 4", () => {
    const l1 = SCRIPT_LESSONS[0].targetOrderSyriac;
    const l2 = SCRIPT_LESSONS[1].targetOrderSyriac;
    const l3 = SCRIPT_LESSONS[2].targetOrderSyriac;
    const l4 = SCRIPT_LESSONS[3].targetOrderSyriac;

    expect(l1).toHaveLength(7);
    expect(l2).toHaveLength(8);
    expect(l3).toHaveLength(7);
    expect(l4).toHaveLength(9);

    const allOrders = [...l1, ...l2, ...l3, ...l4];
    expect(new Set(allOrders).size).toBe(31);
  });

  test("builds intro cards and targeted quiz questions while respecting silentMode", () => {
    const letters = buildMockLetters();
    const vowels = buildMockVowels();
    const deterministicRng = () => 0.25;

    const silentDeck = buildScriptLessonDeck("script_01_letters_a", letters, vowels, {
      silentMode: true,
      rng: deterministicRng,
    });
    expect(silentDeck).not.toBeNull();
    expect(silentDeck?.introCards).toHaveLength(7);
    expect(silentDeck?.questions.length).toBeGreaterThanOrEqual(8);
    expect(silentDeck?.questions.every((q) => q.type !== "audio_to_serto")).toBe(true);

    const audioDeck = buildScriptLessonDeck("script_02_letters_b", letters, vowels, {
      silentMode: false,
      rng: deterministicRng,
    });
    expect(audioDeck?.introCards).toHaveLength(8);
    expect(audioDeck?.questions.some((q) => q.type === "audio_to_serto")).toBe(true);
  });

  test("renders combining Zow'e vowel marks on a visible Beṯ carrier letter", () => {
    expect(formatVowelCarrierSerto("\u0730")).toBe("ܒ\u0730");
    expect(formatVowelCarrierSerto("ܝ")).toBe("ܝ");

    const deck = buildScriptLessonDeck(
      "script_05_vowels_zowe",
      buildMockLetters(),
      buildMockVowels(),
      { rng: () => 0.4 }
    );
    expect(deck?.introCards[0].sertoMain).toBe("ܒ\u0730");
    expect(deck?.questions.length).toBeGreaterThanOrEqual(5);
    expect(
      deck?.questions.every((q) => q.promptSerto && !/^[\u0730-\u074A]+$/.test(q.promptSerto))
    ).toBe(true);
  });

  test("resolves script phase summary across new, partial, completed, and skipped states", () => {
    const fresh = resolveScriptPhaseSummary({}, false);
    expect(fresh.completedCount).toBe(0);
    expect(fresh.isCompleted).toBe(false);
    expect(fresh.activeLesson?.id).toBe("script_01_letters_a");

    const partial = resolveScriptPhaseSummary(
      {
        script_01_letters_a: { status: "completed", bestScore: 90 },
        script_02_letters_b: { status: "in_progress", bestScore: 60 },
      },
      false
    );
    expect(partial.completedCount).toBe(1);
    expect(partial.activeLesson?.id).toBe("script_02_letters_b");

    const allDone = resolveScriptPhaseSummary(
      Object.fromEntries(
        SCRIPT_LESSONS.map((l) => [l.id, { status: "completed" as const, bestScore: 100 }])
      ),
      false
    );
    expect(allDone.isCompleted).toBe(true);
    expect(allDone.activeLesson).toBeNull();

    const skipped = resolveScriptPhaseSummary({}, true);
    expect(skipped.isSkipped).toBe(true);
  });
});
