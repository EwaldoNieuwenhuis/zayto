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
  test("cleanSertoDisplay stript grammaticale haakjes zoals (ܐܬܹ)", () => {
    expect(cleanSertoDisplay("ܣܰܟܺܝܢܐ (ܐܬܹ)")).toBe("ܣܰܟܺܝܢܐ");
    expect(cleanSertoDisplay("ܫܠܳܡܐ")).toBe("ܫܠܳܡܐ");
  });

  test("cleanLatinDisplay stript woordenboek-annotaties zoals (f.)", () => {
    expect(cleanLatinDisplay("sakino (f.)")).toBe("sakino");
    expect(cleanLatinDisplay("kṯowo (m.)")).toBe("kṯowo");
  });

  test("splitSertoGraphemes houdt Zow'e klinkers en Rukkoxo bij hun basisletter", () => {
    const graphemes = splitSertoGraphemes("ܫܠܳܡܐ");
    expect(graphemes).toHaveLength(4);
    expect(graphemes[0]).toBe("ܫ");
    expect(graphemes[1]).toBe("ܠܳ");
    expect(graphemes[2]).toBe("ܡ");
    expect(graphemes[3]).toBe("ܐ");
  });

  test("buildSertoTileChunks gebruikt losse letters bij <= 4 en 2-3 letter chunks bij 5+", () => {
    const shortChunks = buildSertoTileChunks("ܫܠܳܡܐ");
    expect(shortChunks).toHaveLength(4);

    const longChunks = buildSertoTileChunks("ܬܶܠܶܒ݂ܺܝܙܝܳܘܢ");
    expect(longChunks.length).toBeLessThan(8);
    expect(longChunks.map((c) => c.raw).join("")).toBe("ܬܶܠܶܒ݂ܺܝܙܝܳܘܢ");
  });

  test("evaluatePhoneticTyping accepteert diakriet-vrije varianten en 1 typfout bij >= 4 tekens", () => {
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

  test("pickPhonologicalDistractors kiest unieke afleiders zonder het doelwoord", () => {
    const distractors = pickPhonologicalDistractors(
      SAMPLE_WORDS[0],
      SAMPLE_WORDS,
      3
    );
    expect(distractors).toHaveLength(3);
    expect(distractors.some((d) => d.id === SAMPLE_WORDS[0].id)).toBe(false);
  });
});
