import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSuryoyeTheme } from "../../theme/colors";
import { WordRow } from "../../db/schema";
import {
  evaluatePhoneticTyping,
  PhoneticTypingResult,
} from "../../engine/suraytLinguistics";

interface PhoneticTypeInputProps {
  word: WordRow;
  disabled: boolean;
  onSubmit: (result: PhoneticTypingResult) => void;
  examMode?: boolean;
}

export const PhoneticTypeInput: React.FC<PhoneticTypeInputProps> = ({
  word,
  disabled,
  onSubmit,
  examMode = false,
}) => {
  const theme = useSuryoyeTheme();
  const [value, setValue] = useState("");

  useEffect(() => {
    setValue("");
  }, [word.id]);

  const handleCheck = () => {
    if (disabled || !value.trim()) return;
    const res = evaluatePhoneticTyping(value, word);
    onSubmit(res);
  };

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.promptCard,
          { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
        ]}
      >
        <Text
          selectable={!examMode}
          style={[styles.promptNl, { color: theme.textPrimary }]}
        >
          {word.translationNl}
        </Text>
      </View>

      <TextInput
        value={value}
        onChangeText={setValue}
        editable={!disabled}
        placeholder={
          examMode
            ? "Typ het Surayt-woord..."
            : "Typ Surayt (bijv. slomo of shlomo)..."
        }
        placeholderTextColor={theme.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        spellCheck={false}
        returnKeyType="done"
        onSubmitEditing={handleCheck}
        style={[
          styles.input,
          {
            backgroundColor: theme.surfaceElevated,
            borderColor: theme.border,
            color: theme.textPrimary,
          },
        ]}
      />

      {!disabled && (
        <Pressable
          disabled={!value.trim()}
          onPress={handleCheck}
          style={[
            styles.checkBtn,
            {
              backgroundColor: value.trim() ? theme.primary : theme.border,
            },
          ]}
        >
          <Text style={styles.checkBtnText}>Controleer</Text>
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    width: "100%",
  },
  promptCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 24,
    paddingHorizontal: 18,
    alignItems: "center",
    marginBottom: 16,
  },
  promptNl: {
    fontFamily: "NotoSans-Bold",
    fontSize: 22,
    textAlign: "center",
  },
  input: {
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontFamily: "NotoSans-Bold",
    fontSize: 17,
    marginBottom: 14,
  },
  checkBtn: {
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
  },
  checkBtnText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 15,
    color: "#FFFFFF",
  },
});
