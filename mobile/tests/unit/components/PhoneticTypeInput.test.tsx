import React from "react";
import { StyleSheet } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";
import { PhoneticTypeInput } from "../../../src/components/exercises/PhoneticTypeInput";
import { SAMPLE_WORDS } from "../../fixtures/words.fixture";

jest.mock("lucide-react-native", () => ({
  X: () => null,
}));

jest.mock("../../../src/hooks/useKeyboardHeight", () => ({
  useKeyboardHeight: () => ({
    keyboardHeight: 0,
    isKeyboardVisible: false,
    keyboardHeightSv: { value: 0 },
  }),
}));

describe("PhoneticTypeInput", () => {
  const promptWord = {
    ...SAMPLE_WORDS[0],
    id: "w_u03_koat_e8270b",
    suraytLat: "koṯat",
    suraytSerto: "ܟܐܬ݂ܰܬ",
    translationNl: "jij komt",
  };

  test("renders prompt text full-width, non-selectable, and with explicit Android-safe lineHeight", async () => {
    const { getByText } = await render(
      <PhoneticTypeInput word={promptWord} disabled={false} onSubmit={jest.fn()} />
    );

    const promptNode = getByText("jij komt");
    expect(promptNode.props.selectable).toBe(false);

    const flattened = StyleSheet.flatten(promptNode.props.style);
    expect(flattened.width).toBe("100%");
    expect(flattened.lineHeight).toBeGreaterThanOrEqual(30);
    expect(flattened.includeFontPadding).toBe(true);
    expect(flattened.textAlign).toBe("center");
  });

  test("renders helper text without em dashes or middle dots in practice mode and hides it in exam mode", async () => {
    const practice = await render(
      <PhoneticTypeInput word={promptWord} disabled={false} onSubmit={jest.fn()} />
    );
    const helper = practice.getByText("Bijv. slomo of shlomo (accenten niet nodig)");
    expect(helper.props.children).not.toContain("\u2014");
    expect(helper.props.children).not.toContain("\u00B7");

    const exam = await render(
      <PhoneticTypeInput word={promptWord} disabled={false} examMode onSubmit={jest.fn()} />
    );
    expect(exam.queryByText(/accenten niet nodig/)).toBeNull();
  });

  test("evaluates and submits typed phonetic answer", async () => {
    const onSubmit = jest.fn();
    const { getByPlaceholderText, getByText } = await render(
      <PhoneticTypeInput word={promptWord} disabled={false} onSubmit={onSubmit} />
    );

    await fireEvent.changeText(getByPlaceholderText("Typ in Surayt..."), "kotat");
    await fireEvent.press(getByText("Controleer"));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      verdict: "exact",
      isCorrect: true,
    });
  });
});
