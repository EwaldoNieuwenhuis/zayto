import {
  hasValidDutchTranslation,
  isMeaningfulExampleSentence,
  sentenceContainsWord,
  splitTextWithHighlight,
} from "../../../src/features/dictionary/exampleSentenceMatcher";

describe("exampleSentenceMatcher", () => {
  test("rejects sentences without a non-empty Dutch translation", () => {
    expect(hasValidDutchTranslation({ translationNl: "" })).toBe(false);
    expect(hasValidDutchTranslation({ translationNl: "   " })).toBe(false);
    expect(hasValidDutchTranslation({ translationNl: "Kerstmis in Zweden" })).toBe(true);
  });

  test("matches whole words across Latin diacritics and rejects substring collisions", () => {
    const wordSlomo = {
      suraytLat: "šlomo",
      suraytLatSearch: "slomo",
      suraytSerto: "ܫܠܳܡܳܐ",
      suraytSertoUnvocalized: "ܫܠܡܐ",
    };

    expect(
      sentenceContainsWord(
        {
          suraytLat: "Šlomo, aydarbo hat?",
          suraytSerto: "ܫܠܳܡܳܐ، ܐܰܝܕܰܪܒܳܐ ܗܰܬ?",
          suraytSertoUnvocalized: "ܫܠܡܐ ܐܝܕܪܒܐ ܗܬ",
          translationNl: "Hallo, hoe gaat het met jou?",
        },
        wordSlomo
      )
    ).toBe(true);

    // Substring "lo" must NOT match inside "Šlomo"
    expect(
      sentenceContainsWord(
        {
          suraytLat: "Šlomo, aydarbo hat?",
          suraytSerto: "ܫܠܳܡܳܐ، ܐܰܝܕܰܪܒܳܐ ܗܰܬ?",
          suraytSertoUnvocalized: "ܫܠܡܐ ܐܝܕܪܒܐ ܗܬ",
          translationNl: "Hallo, hoe gaat het met jou?",
        },
        {
          suraytLat: "lo",
          suraytLatSearch: "lo",
          suraytSerto: "ܠܳܐ",
          suraytSertoUnvocalized: "ܠܐ",
        }
      )
    ).toBe(false);
  });

  test("rejects unrelated lesson sentences and untranslated lesson headings", () => {
    const phrase = {
      suraytLat: "gëd mëfṣoḥina",
      suraytLatSearch: "ged mefsohina",
      suraytSerto: "ܓܶܕ ܡܷܦܨܳܚܺܝܢܰܐ",
      suraytSertoUnvocalized: "ܓܕ ܡܦܨܚܝܢܐ",
    };

    expect(
      sentenceContainsWord(
        {
          suraytLat: "Cedo zcuro bu Swed",
          suraytSerto: "ܥܺܐܕܳܐ ܙܥܽܘܪܳܐ ܒܽܘ ܣܘܶܕ",
          suraytSertoUnvocalized: "ܥܐܕܐ ܙܥܘܪܐ ܒܘ ܣܘܕ",
          translationNl: "",
        },
        phrase
      )
    ).toBe(false);

    expect(
      sentenceContainsWord(
        {
          suraytLat: "I Iqarto d be Marawge kocayšo b aṭrawoṯe mšaḥëlfe d Awrupa.",
          suraytSerto: "ܐܺܝ ܐܺܝܩܰܪܬܳܐ ܕܒܶܐ ܡܰܪܰܘܓܶܐ",
          suraytSertoUnvocalized: "ܐܝ ܐܝܩܪܬܐ ܕܒܐ ܡܪܘܓܐ",
          translationNl: "De familie Be Marawge leeft in verschillende Europese landen.",
        },
        phrase
      )
    ).toBe(false);
  });

  test("highlights matched tokens in Latin and vocalized Serto while preserving original characters", () => {
    const latinSegments = splitTextWithHighlight("Šlomo, aydarbo hat?", "slomo", "latin");
    expect(latinSegments).toEqual([
      { text: "Šlomo", highlighted: true },
      { text: ", aydarbo hat?", highlighted: false },
    ]);

    const sertoSegments = splitTextWithHighlight("ܐܽܘ ܐܰܠܡܳܢܳܝܳܐ ܛܳܒܳܐ ܝܳܐ.", "ܐܠܡܢܝܐ", "serto");
    expect(sertoSegments).toEqual([
      { text: "ܐܽܘ ", highlighted: false },
      { text: "ܐܰܠܡܳܢܳܝܳܐ", highlighted: true },
      { text: " ܛܳܒܳܐ ܝܳܐ.", highlighted: false },
    ]);
  });

  test("rejects 1-word tautological sentences, numbered vocab lines, and German stubs", () => {
    const earWord = {
      suraytLat: "aḏno",
      suraytLatSearch: "adno",
      suraytSerto: "ܐܰܕ݂ܢܳܐ",
      suraytSertoUnvocalized: "ܐܕܢܐ",
      pluralLat: "aḏne, aḏnoṯe",
      pluralSerto: "ܐܰܕ݂ܢܶܐ",
    };

    expect(isMeaningfulExampleSentence({ suraytLat: "aḏno", translationNl: "oor" }, earWord)).toBe(
      false
    );
    expect(
      isMeaningfulExampleSentence({ suraytLat: "5. aḏno / aḏne", translationNl: "oor" }, earWord)
    ).toBe(false);
    expect(
      isMeaningfulExampleSentence({ suraytLat: "Madrašto towo", translationNl: "Schule" }, earWord)
    ).toBe(false);

    // Plural form matches and highlights in a genuine multi-word sentence
    expect(
      sentenceContainsWord(
        {
          suraytLat: "An aḏne di emi",
          suraytSerto: "ܐܰܢ ܐܰܕ݂ܢܶܐ ܕܺܝ ܐܶܡܺܝ",
          suraytSertoUnvocalized: "ܐܢ ܐܕܢܐ ܕܝ ܐܡܝ",
          translationNl: "De oren van mijn moeder",
        },
        earWord
      )
    ).toBe(true);
    expect(splitTextWithHighlight("An aḏne di emi", "aḏno", "latin", "aḏne, aḏnoṯe")).toEqual([
      { text: "An ", highlighted: false },
      { text: "aḏne", highlighted: true },
      { text: " di emi", highlighted: false },
    ]);
  });
});
