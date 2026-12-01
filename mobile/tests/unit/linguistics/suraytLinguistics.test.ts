import {
  buildSertoTileChunks,
  cleanLatinDisplay,
  cleanSertoDisplay,
  evaluatePhoneticTyping,
  pickPhonologicalDistractors,
  splitSertoGraphemes,
} from "../../../src/engine/suraytLinguistics";
import { SAMPLE_WORDS } from "../../fixtures/words.fixture";

describe("suraytLinguistics", () => {
  test("cleanSertoDisplay strips grammatical annotations such as (ܐܬܹ) and stray Roman numerals", () => {
    expect(cleanSertoDisplay("ܣܰܟܺܝܢܐ (ܐܬܹ)")).toBe("ܣܰܟܺܝܢܐ");
    expect(cleanSertoDisplay("ܫܠܳܡܐ")).toBe("ܫܠܳܡܐ");
    expect(cleanSertoDisplay("ܐܳܠܰܦܒܶܝܬ I")).toBe("ܐܳܠܰܦܒܶܝܬ");
    expect(cleanSertoDisplay("ܒܰܝܬܐ II")).toBe("ܒܰܝܬܐ");
  });

  test("cleanLatinDisplay strips dictionary annotations such as (f.)", () => {
    expect(cleanLatinDisplay("sakino (f.)")).toBe("sakino");
    expect(cleanLatinDisplay("kṯowo (m.)")).toBe("kṯowo");
  });

  test("splitSertoGraphemes keeps Zow'e vowels and Rukkoxo attached to their base letter", () => {
    const graphemes = splitSertoGraphemes("ܫܠܳܡܐ");
    expect(graphemes).toHaveLength(4);
    expect(graphemes[0]).toBe("ܫ");
    expect(graphemes[1]).toBe("ܠܳ");
    expect(graphemes[2]).toBe("ܡ");
    expect(graphemes[3]).toBe("ܐ");
  });

  test("buildSertoTileChunks uses single letters for <= 4 graphemes and 2-3 letter chunks for 5+", () => {
    const shortChunks = buildSertoTileChunks("ܫܠܳܡܐ");
    expect(shortChunks).toHaveLength(4);

    const longChunks = buildSertoTileChunks("ܬܶܠܶܒ݂ܺܝܙܝܳܘܢ");
    expect(longChunks.length).toBeLessThan(8);
    expect(longChunks.map((c) => c.raw).join("")).toBe("ܬܶܠܶܒ݂ܺܝܙܝܳܘܢ");
  });

  test("evaluatePhoneticTyping accepts diacritic-free variants and 1 typo for length >= 4", () => {
    const slomo = SAMPLE_WORDS[0];
    expect(evaluatePhoneticTyping("slomo", slomo)).toMatchObject({
      verdict: "exact",
      isCorrect: true,
    });
    expect(evaluatePhoneticTyping("shlomo", slomo)).toMatchObject({
      verdict: "exact",
      isCorrect: true,
    });
    expect(evaluatePhoneticTyping("slomoo", slomo)).toMatchObject({
      verdict: "almost",
      isCorrect: true,
    });
    expect(evaluatePhoneticTyping("baito", slomo)).toMatchObject({
      verdict: "wrong",
      isCorrect: false,
    });
  });

  test("pickPhonologicalDistractors selects unique distractors excluding the target word", () => {
    const distractors = pickPhonologicalDistractors(SAMPLE_WORDS[0], SAMPLE_WORDS, 3);
    expect(distractors).toHaveLength(3);
    expect(distractors.some((d) => d.id === SAMPLE_WORDS[0].id)).toBe(false);
  });
});
