import {
  hasValidDutchTranslation,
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
});
