import React from "react";
import { render } from "@testing-library/react-native";
import { AlphabetLetterItem } from "../../../src/core/db/repositories";
import { JoiningFormsSection } from "../../../src/features/alphabet/components/JoiningFormsSection";
import {
  buildLetterJoiningForms,
  JOINING_CONCEPT_EXPLANATION_NL,
} from "../../../src/features/alphabet/model/alphabetHubModel";

const BET_LETTER: AlphabetLetterItem = {
  id: "alpha_02_b",
  orderSyriac: 2,
  orderLatin: 2,
  nameLat: "Beṯ",
  latinChar: "b",
  latinUpper: "B",
  phoneticValue: "b",
  sertoIsolated: "ܒ",
  sertoInitial: "ܒـ",
  sertoMedial: "ـܒـ",
  sertoFinal: "ـܒ",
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
};

describe("JoiningFormsSection", () => {
  test("renders plain-Dutch concept explanation and unbroken Serto context strings", async () => {
    const model = buildLetterJoiningForms(BET_LETTER);
    const { getByText } = await render(<JoiningFormsSection model={model} />);

    expect(getByText(JOINING_CONCEPT_EXPLANATION_NL)).toBeTruthy();

    // Medial context word must be rendered as a single unbroken string (not split across nested <Text>)
    const medialContextNode = getByText("\u2009ܡܒܡ\u2009");
    expect(typeof medialContextNode.props.children).toBe("string");
  });
});
