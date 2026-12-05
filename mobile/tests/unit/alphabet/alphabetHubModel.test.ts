import { AlphabetLetterItem, AlphabetVowelItem } from "../../../src/core/db/repositories";
import {
  buildLetterJoiningForms,
  buildMasteredLetterOrderSet,
  buildVowelHubModel,
  filterAndSortLetters,
  getCardAudioTarget,
  getLetterSoundSummaryNl,
  getLinkedVariants,
  getParentBaseLetter,
} from "../../../src/features/alphabet/model/alphabetHubModel";

function makeLetter(overrides: Partial<AlphabetLetterItem>): AlphabetLetterItem {
  return {
    id: "alpha_01_a",
    orderSyriac: 1,
    orderLatin: 1,
    nameLat: "Olaf",
    latinChar: "a",
    latinUpper: "A",
    phoneticValue: "-",
    sertoIsolated: "ܐ",
    sertoInitial: "ܐ",
    sertoMedial: "",
    sertoFinal: "ـܐ",
    joiningType: "right_only",
    exampleInitialSerto: "ܐܒ...",
    exampleMedialSerto: "ܒܐܒ...",
    exampleFinalSerto: "...ܒܐ",
    isBegadkefat: false,
    begadkefatExamples: [],
    pronunciationNoteNl: "",
    examples: [],
    audioUrl: "https://textbook.surayt.com/files/14209.mp3",
    audioAltUrl: null,
    audioVerified: true,
    audioKind: "letter_name",
    audioExampleLabel: "",
    ...overrides,
  };
}

function makeSampleVowels(): AlphabetVowelItem[] {
  return [
    {
      id: "vowel_classic_01",
      orderIndex: 1,
      system: "classical",
      nameLat: "Ftoḥo",
      latinValue: "A",
      symbolSerto: "\u0732",
      position: "above",
      isShort: false,
      explanationNl: "Klassiek klinkerteken.",
      examples: [],
      audioUrl: null,
      audioAltUrl: null,
      audioVerified: false,
    },
    {
      id: "vowel_surayt_06",
      orderIndex: 6,
      system: "surayt",
      nameLat: "Ftoḥo",
      latinValue: "A",
      symbolSerto: "\u0732",
      position: "above",
      isShort: false,
      explanationNl: "Surayt-klinker boven de medeklinker.",
      examples: [],
      audioUrl: null,
      audioAltUrl: null,
      audioVerified: false,
    },
    {
      id: "vowel_surayt_09",
      orderIndex: 9,
      system: "surayt",
      nameLat: "Ftoḥo karyo",
      latinValue: "kort /a/ (= ä)",
      symbolSerto: "\u0731",
      position: "below",
      isShort: true,
      explanationNl: "Korte Surayt-klinker onder de medeklinker.",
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
      explanationNl: "Klinker weergegeven als letter.",
      examples: [],
      audioUrl: null,
      audioAltUrl: null,
      audioVerified: false,
    },
    {
      id: "vowel_phon_13",
      orderIndex: 13,
      system: "phonetic",
      nameLat: "knie",
      latinValue: "knie",
      symbolSerto: "",
      position: "phonetic",
      isShort: false,
      explanationNl: "barko",
      examples: [
        {
          suraytLat: "barko",
          suraytSerto: "ܒܰܪܟܐ",
          translationNl: "knie",
          highlightLatin: null,
          highlightSerto: null,
          audioUrl: "https://textbook.surayt.com/files/barko.mp3",
          audioAltUrl: null,
          audioVerified: true,
        },
      ],
      audioUrl: null,
      audioAltUrl: null,
      audioVerified: false,
    },
    {
      id: "vowel_phon_14",
      orderIndex: 14,
      system: "phonetic",
      nameLat: "geit",
      latinValue: "geit",
      symbolSerto: "",
      position: "phonetic",
      isShort: false,
      explanationNl: "cezo",
      examples: [
        {
          suraytLat: "cezo",
          suraytSerto: "ܥܶܙܐ",
          translationNl: "geit",
          highlightLatin: null,
          highlightSerto: null,
          audioUrl: "https://textbook.surayt.com/files/cezo.mp3",
          audioAltUrl: null,
          audioVerified: true,
        },
        {
          suraytLat: "ṭimo",
          suraytSerto: "ܛܝܡܐ",
          translationNl: "waarde(vol)",
          highlightLatin: null,
          highlightSerto: null,
          audioUrl: "https://textbook.surayt.com/files/timo.mp3",
          audioAltUrl: null,
          audioVerified: true,
        },
      ],
      audioUrl: null,
      audioAltUrl: null,
      audioVerified: false,
    },
    {
      id: "vowel_phon_18",
      orderIndex: 18,
      system: "phonetic",
      nameLat: "watermeloen",
      latinValue: "watermeloen",
      symbolSerto: "",
      position: "phonetic",
      isShort: false,
      explanationNl: "žäbaše",
      examples: [
        {
          suraytLat: "žäbaše",
          suraytSerto: "ܙ̰ܰܒܰܫܶܐ",
          translationNl: "watermeloen",
          highlightLatin: null,
          highlightSerto: null,
          audioUrl: "https://textbook.surayt.com/files/zabase.mp3",
          audioAltUrl: null,
          audioVerified: true,
        },
      ],
      audioUrl: null,
      audioAltUrl: null,
      audioVerified: false,
    },
  ];
}

describe("alphabetHubModel", () => {
  test("buildLetterJoiningForms renders 2 true forms (never '-' or em dash) for right-only letters", () => {
    const olaf = makeLetter({
      id: "alpha_01_a",
      orderSyriac: 1,
      sertoIsolated: "ܐ",
      joiningType: "right_only",
    });

    const model = buildLetterJoiningForms(olaf);
    expect(model.isRightOnly).toBe(true);
    expect(model.introExplanationNl).toContain("In Serto zitten letters aan elkaar vast");
    expect(model.cards).toHaveLength(2);
    expect(model.cards.map((c) => c.labelNl)).toEqual(["Los / Begin", "Midden / Einde"]);
    expect(model.cards.map((c) => c.stepNumber)).toEqual([1, 2]);
    for (const card of model.cards) {
      expect(card.glyphSerto).not.toContain("-");
      expect(card.glyphSerto).not.toContain("\u2014");
      expect(card.contextSerto).not.toContain("...");
      expect(card.glyphSerto).toContain("ܐ");
    }
  });

  test("buildLetterJoiningForms deterministically builds 4 natural-order forms even when DB columns are blank", () => {
    const tet = makeLetter({
      id: "alpha_14_sym",
      orderSyriac: 14,
      nameLat: "Ṭeṯ",
      latinChar: "ṭ",
      sertoIsolated: "ܛ",
      sertoInitial: "",
      sertoMedial: "",
      sertoFinal: "",
      joiningType: "dual",
    });

    const model = buildLetterJoiningForms(tet);
    expect(model.isRightOnly).toBe(false);
    expect(model.cards).toHaveLength(4);
    expect(model.cards.map((c) => c.labelNl)).toEqual([
      "Los",
      "Begin (rechts)",
      "Midden",
      "Einde (links)",
    ]);
    expect(model.cards.map((c) => c.stepNumber)).toEqual([1, 2, 3, 4]);
    for (const card of model.cards) {
      expect(card.glyphSerto).toContain("ܛ");
      expect(card.glyphSerto).not.toContain("-");
    }
  });

  test("getLetterSoundSummaryNl replaces raw '-' for Olaf and avoids B / b uppercase notation", () => {
    const olaf = makeLetter({ orderSyriac: 1, phoneticValue: "-" });
    const summary = getLetterSoundSummaryNl(olaf);
    expect(summary).toContain("Klinkerdrager");
    expect(summary).not.toContain("klank: -");
    expect(summary).not.toContain("\u2014");
    expect(summary).not.toContain("\u00B7");

    const bet = makeLetter({ orderSyriac: 2, latinChar: "b", latinUpper: "B", phoneticValue: "b" });
    expect(getLetterSoundSummaryNl(bet)).toBe("Klank: b");
  });

  test("links base letters to their variants and provides example audio fallback for variants", () => {
    const bet = makeLetter({
      id: "alpha_02_b",
      orderSyriac: 2,
      orderLatin: 2,
      nameLat: "Beṯ",
      latinChar: "b",
      sertoIsolated: "ܒ",
      joiningType: "dual",
    });
    const betSoft = makeLetter({
      id: "alpha_03_v",
      orderSyriac: 3,
      orderLatin: 26,
      nameLat: "Beṯ (zacht: v)",
      latinChar: "v",
      phoneticValue: "v",
      sertoIsolated: "ܒ݂",
      joiningType: "dual",
      audioKind: "none",
      audioUrl: null,
      examples: [
        {
          suraytLat: "kṯowo",
          suraytSerto: "ܟܬ݂ܳܒ݂ܐ",
          translationNl: "boek",
          highlightLatin: null,
          highlightSerto: "ܒ݂",
          audioUrl: "https://textbook.surayt.com/files/ktowo.mp3",
          audioAltUrl: null,
          audioVerified: true,
        },
      ],
    });

    expect(getLinkedVariants(bet, [bet, betSoft])).toEqual([betSoft]);
    expect(getParentBaseLetter(betSoft, [bet, betSoft])).toEqual(bet);

    const variantAudio = getCardAudioTarget(betSoft);
    expect(variantAudio?.isExampleWord).toBe(true);
    expect(variantAudio?.buttonLabelNl).toBe("Hoor 'v' in 'kṯowo'");
    expect(variantAudio?.audioUrl).toBe("https://textbook.surayt.com/files/ktowo.mp3");

    expect(
      filterAndSortLetters([bet, betSoft], { filter: "base", query: "", sortOrder: "syriac" })
    ).toEqual([bet]);
    expect(
      filterAndSortLetters([bet, betSoft], { filter: "variants", query: "", sortOrder: "syriac" })
    ).toEqual([betSoft]);
    expect(
      filterAndSortLetters([bet, betSoft], { filter: "base", query: "vaas", sortOrder: "syriac" })
    ).toEqual([betSoft]);
  });

  test("buildMasteredLetterOrderSet marks target letters of completed script lessons", () => {
    const mastered = buildMasteredLetterOrderSet({
      script_01_letters_a: {
        status: "completed",
        bestScore: 90,
      },
    });
    expect(mastered.has(1)).toBe(true);
    expect(mastered.has(2)).toBe(true);
    expect(mastered.has(13)).toBe(false);
  });

  test("buildVowelHubModel groups Surayt vowels with Bet carrier, audio, and sound-first phonetic headers", () => {
    const model = buildVowelHubModel(makeSampleVowels());

    expect(model.suraytVowelCount).toBe(3);
    expect(model.suraytGroups.map((g) => g.key)).toEqual(["above", "below", "letter"]);
    expect(model.classicalVowels).toHaveLength(1);
    expect(model.classicalVowels[0].displayCarrierSerto).toBe("ܒ\u0732");

    const aboveA = model.suraytGroups[0].items[0];
    expect(aboveA.displayCarrierSerto).toBe("ܒ\u0732");
    expect(aboveA.audioExample?.suraytLat).toBe("barko");

    const belowShortA = model.suraytGroups[1].items[0];
    expect(belowShortA.displayCarrierSerto).toBe("ܒ\u0731");
    expect(belowShortA.plainSoundNl).toBe("korte a (als in 'bak')");
    expect(belowShortA.audioExample?.suraytLat).toBe("žäbaše");

    const letterI = model.suraytGroups[2].items[0];
    expect(letterI.displayCarrierSerto).toBe("ܝ");
    expect(letterI.audioExample?.suraytLat).toBe("ṭimo");

    // Phonetic group headers are sound-first, never raw scraped Dutch nouns like 'knie' or 'geit'
    const phoneticTitles = model.phoneticGroups.map((g) => g.titleNl);
    expect(phoneticTitles).not.toContain("knie");
    expect(phoneticTitles).not.toContain("geit");
    expect(phoneticTitles).not.toContain("watermeloen");
    for (const title of phoneticTitles) {
      expect(title).not.toContain("\u2014");
      expect(title).not.toContain("\u00B7");
    }
  });
});
