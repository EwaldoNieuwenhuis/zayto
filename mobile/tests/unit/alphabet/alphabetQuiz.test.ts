import { AlphabetLetterItem, AlphabetVowelItem } from "../../../src/core/db/repositories";
import { buildAlphabetQuiz } from "../../../src/features/alphabet/engine/alphabetQuiz";

function makeSampleLetters(): AlphabetLetterItem[] {
  return [
    {
      id: "alpha_01_a",
      orderSyriac: 1,
      orderLatin: 1,
      nameLat: "Olaf",
      latinChar: "a",
      latinUpper: "A",
      phoneticValue: "a",
      sertoIsolated: "ܐ",
      sertoInitial: "ܐ",
      sertoMedial: "",
      sertoFinal: "ـܐ",
      joiningType: "right_only",
      exampleInitialSerto: "ܐܰܒܐ",
      exampleMedialSerto: "",
      exampleFinalSerto: "ܒܰܒܐ",
      isBegadkefat: false,
      begadkefatExamples: [],
      pronunciationNoteNl: "",
      examples: [],
      audioUrl: "https://textbook.surayt.com/files/14209.mp3",
      audioAltUrl: null,
      audioVerified: true,
      audioKind: "letter_name",
      audioExampleLabel: "",
    },
    {
      id: "alpha_02_b",
      orderSyriac: 2,
      orderLatin: 2,
      nameLat: "Beṯ",
      latinChar: "b",
      latinUpper: "B",
      phoneticValue: "b / v",
      sertoIsolated: "ܒ",
      sertoInitial: "ܒـ",
      sertoMedial: "ـܒـ",
      sertoFinal: "ـܒ",
      joiningType: "dual",
      exampleInitialSerto: "ܒܰܝܬܐ",
      exampleMedialSerto: "ܐܰܒܪܐ",
      exampleFinalSerto: "ܠܶܒ",
      isBegadkefat: true,
      begadkefatExamples: [],
      pronunciationNoteNl: "",
      examples: [],
      audioUrl: "https://textbook.surayt.com/files/14210.mp3",
      audioAltUrl: null,
      audioVerified: true,
      audioKind: "letter_name",
      audioExampleLabel: "",
    },
    {
      id: "alpha_03_v",
      orderSyriac: 3,
      orderLatin: 26,
      nameLat: "Beṯ (zacht: v)",
      latinChar: "v",
      latinUpper: "V",
      phoneticValue: "v",
      sertoIsolated: "ܒ݂",
      sertoInitial: "ܒ݂ـ",
      sertoMedial: "ـܒ݂ـ",
      sertoFinal: "ـܒ݂",
      joiningType: "dual",
      exampleInitialSerto: "",
      exampleMedialSerto: "",
      exampleFinalSerto: "",
      isBegadkefat: true,
      begadkefatExamples: [],
      pronunciationNoteNl: "",
      examples: [],
      audioUrl: null,
      audioAltUrl: null,
      audioVerified: false,
      audioKind: "none",
      audioExampleLabel: "",
    },
    {
      id: "alpha_04_d",
      orderSyriac: 4,
      orderLatin: 4,
      nameLat: "Dolaṯ",
      latinChar: "d",
      latinUpper: "D",
      phoneticValue: "d",
      sertoIsolated: "ܕ",
      sertoInitial: "ܕ",
      sertoMedial: "",
      sertoFinal: "ـܕ",
      joiningType: "right_only",
      exampleInitialSerto: "ܕܰܗܒܐ",
      exampleMedialSerto: "",
      exampleFinalSerto: "",
      isBegadkefat: true,
      begadkefatExamples: [],
      pronunciationNoteNl: "",
      examples: [],
      audioUrl: "https://textbook.surayt.com/files/14212.mp3",
      audioAltUrl: null,
      audioVerified: true,
      audioKind: "letter_name",
      audioExampleLabel: "",
    },
    {
      id: "alpha_05_h",
      orderSyriac: 5,
      orderLatin: 5,
      nameLat: "He",
      latinChar: "h",
      latinUpper: "H",
      phoneticValue: "h",
      sertoIsolated: "ܗ",
      sertoInitial: "ܗ",
      sertoMedial: "",
      sertoFinal: "ـܗ",
      joiningType: "right_only",
      exampleInitialSerto: "",
      exampleMedialSerto: "",
      exampleFinalSerto: "",
      isBegadkefat: false,
      begadkefatExamples: [],
      pronunciationNoteNl: "",
      examples: [],
      audioUrl: "https://textbook.surayt.com/files/14213.mp3",
      audioAltUrl: null,
      audioVerified: true,
      audioKind: "letter_name",
      audioExampleLabel: "",
    },
  ];
}

function makeSampleVowels(): AlphabetVowelItem[] {
  return [
    {
      id: "v1",
      orderIndex: 1,
      system: "classical",
      nameLat: "Pṯoḥo",
      latinValue: "a",
      symbolSerto: "ܰ",
      position: "above",
      isShort: false,
      explanationNl: "Klassieke a.",
      examples: [],
      audioUrl: null,
      audioAltUrl: null,
      audioVerified: false,
    },
    {
      id: "v2",
      orderIndex: 2,
      system: "classical",
      nameLat: "Zqofo",
      latinValue: "o",
      symbolSerto: "ܳ",
      position: "above",
      isShort: false,
      explanationNl: "Klassieke o.",
      examples: [],
      audioUrl: null,
      audioAltUrl: null,
      audioVerified: false,
    },
    {
      id: "v3",
      orderIndex: 3,
      system: "classical",
      nameLat: "Rboṣo",
      latinValue: "e",
      symbolSerto: "ܶ",
      position: "above",
      isShort: false,
      explanationNl: "Klassieke e.",
      examples: [],
      audioUrl: null,
      audioAltUrl: null,
      audioVerified: false,
    },
    {
      id: "v4",
      orderIndex: 4,
      system: "classical",
      nameLat: "Ḥboṣo",
      latinValue: "i",
      symbolSerto: "ܺ",
      position: "above",
      isShort: false,
      explanationNl: "Klassieke i.",
      examples: [],
      audioUrl: null,
      audioAltUrl: null,
      audioVerified: false,
    },
  ];
}

function makeDeterministicRng(seed = 42): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

describe("buildAlphabetQuiz", () => {
  test("builds 10 mixed questions with 4 unique options and a valid correctOptionId", () => {
    const questions = buildAlphabetQuiz(makeSampleLetters(), makeSampleVowels(), {
      count: 10,
      silentMode: false,
      rng: makeDeterministicRng(7),
    });

    expect(questions).toHaveLength(10);
    const types = new Set(questions.map((q) => q.type));
    expect(types.has("audio_to_serto")).toBe(true);
    expect(types.has("serto_to_latin")).toBe(true);
    expect(types.has("joining_to_letter")).toBe(true);
    expect(types.has("vowel_to_sound")).toBe(true);

    for (const q of questions) {
      expect(q.options).toHaveLength(4);
      const uniqueLabels = new Set(q.options.map((o) => o.label));
      expect(uniqueLabels.size).toBe(4);
      expect(q.options.some((o) => o.id === q.correctOptionId)).toBe(true);
      if (q.type === "audio_to_serto") {
        expect(q.correctOptionId).not.toBe("alpha_03_v");
      }
    }
  });

  test("omits audio_to_serto questions when silentMode is enabled", () => {
    const questions = buildAlphabetQuiz(makeSampleLetters(), makeSampleVowels(), {
      count: 8,
      silentMode: true,
      rng: makeDeterministicRng(11),
    });

    expect(questions).toHaveLength(8);
    expect(questions.every((q) => q.type !== "audio_to_serto")).toBe(true);
  });

  test("returns empty array when fewer than 4 letters are available", () => {
    expect(buildAlphabetQuiz(makeSampleLetters().slice(0, 2), makeSampleVowels())).toEqual([]);
  });

  test("focuses exclusively on vowel questions when focus is 'vowels'", () => {
    const questions = buildAlphabetQuiz(makeSampleLetters(), makeSampleVowels(), {
      count: 6,
      focus: "vowels",
      rng: makeDeterministicRng(13),
    });

    expect(questions).toHaveLength(6);
    expect(questions.every((q) => q.type === "vowel_to_sound")).toBe(true);
  });

  test("omits vowel questions when focus is 'letters'", () => {
    const questions = buildAlphabetQuiz(makeSampleLetters(), makeSampleVowels(), {
      count: 8,
      focus: "letters",
      rng: makeDeterministicRng(17),
    });

    expect(questions).toHaveLength(8);
    expect(questions.every((q) => q.type !== "vowel_to_sound")).toBe(true);
  });

  test("never leaks answers in promptSubtitleNl or audio on visual reading questions", () => {
    const questions = buildAlphabetQuiz(makeSampleLetters(), makeSampleVowels(), {
      count: 16,
      focus: "all",
      rng: makeDeterministicRng(23),
    });

    for (const q of questions) {
      const correct = q.options.find((o) => o.id === q.correctOptionId)!;
      if (q.type === "vowel_to_sound") {
        expect(q.promptSubtitleNl).toBeUndefined();
        expect(q.promptTitleNl).not.toContain(correct.sublabel ?? "__none__");
        for (const opt of q.options) {
          expect(opt.label).not.toMatch(/Schwa|\/[ae]\//i);
        }
      }
      if (q.type === "serto_to_latin" || q.type === "joining_to_letter") {
        expect(q.audioUrl).toBeNull();
        expect(q.audioAltUrl).toBeNull();
        expect(q.promptSubtitleNl).toBeUndefined();
      }
    }
  });

  test("deduplicates vowel quiz options by formatted label when raw latinValue differs", () => {
    const vowelsWithDuplicateFormattedLabel: AlphabetVowelItem[] = [
      ...makeSampleVowels(),
      {
        id: "v5_u",
        orderIndex: 5,
        system: "surayt",
        nameLat: "Cṣoṣo (u)",
        latinValue: "u",
        symbolSerto: "ܘ",
        position: "letter",
        isShort: false,
        explanationNl: "Klinker oe.",
        examples: [],
        audioUrl: null,
        audioAltUrl: null,
        audioVerified: false,
      },
      {
        id: "v6_oe",
        orderIndex: 6,
        system: "surayt",
        nameLat: "Cṣoṣo (oe)",
        latinValue: "oe",
        symbolSerto: "ܽ",
        position: "above",
        isShort: false,
        explanationNl: "Klassieke oe.",
        examples: [],
        audioUrl: null,
        audioAltUrl: null,
        audioVerified: false,
      },
      {
        id: "v7_a",
        orderIndex: 7,
        system: "surayt",
        nameLat: "Ftoḥo",
        latinValue: "a",
        symbolSerto: "ܰ",
        position: "above",
        isShort: false,
        explanationNl: "Surayt a.",
        examples: [],
        audioUrl: null,
        audioAltUrl: null,
        audioVerified: false,
      },
      {
        id: "v8_e",
        orderIndex: 8,
        system: "surayt",
        nameLat: "Rboṣo",
        latinValue: "e",
        symbolSerto: "ܶ",
        position: "above",
        isShort: false,
        explanationNl: "Surayt e.",
        examples: [],
        audioUrl: null,
        audioAltUrl: null,
        audioVerified: false,
      },
      {
        id: "v9_o",
        orderIndex: 9,
        system: "surayt",
        nameLat: "Zqofo",
        latinValue: "o",
        symbolSerto: "ܳ",
        position: "above",
        isShort: false,
        explanationNl: "Surayt o.",
        examples: [],
        audioUrl: null,
        audioAltUrl: null,
        audioVerified: false,
      },
    ];

    const questions = buildAlphabetQuiz(makeSampleLetters(), vowelsWithDuplicateFormattedLabel, {
      count: 10,
      focus: "vowels",
      rng: makeDeterministicRng(29),
    });

    expect(questions).toHaveLength(10);
    for (const q of questions) {
      const labels = q.options.map((o) => o.label);
      expect(new Set(labels).size).toBe(4);
    }
  });
});
