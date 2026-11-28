import React, { useEffect, useState } from "react";
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { X } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../theme/colors";
import { WordRow } from "../../db/schema";
import {
  evaluatePhoneticTyping,
  PhoneticTypingResult,
  TypingVerdict,
} from "../../engine/suraytLinguistics";
import { useKeyboardHeight } from "../../hooks/useKeyboardHeight";

interface PhoneticTypeInputProps {
  word: WordRow;
  disabled: boolean;
  onSubmit: (result: PhoneticTypingResult) => void;
  examMode?: boolean;
  keepKeyboardOpen?: boolean;
}

export const PhoneticTypeInput: React.FC<PhoneticTypeInputProps> = ({
  word,
  disabled,
  onSubmit,
  examMode = false,
  keepKeyboardOpen = false,
}) => {
  const theme = useSuryoyeTheme();
  const { isKeyboardVisible } = useKeyboardHeight();
  const [value, setValue] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [verdict, setVerdict] = useState<TypingVerdict | null>(null);

  useEffect(() => {
    setValue("");
    setVerdict(null);
  }, [word.id]);

  const canCheck = value.trim().length > 0;

  const handleCheck = () => {
    if (disabled || !canCheck) return;
    if (!keepKeyboardOpen) {
      Keyboard.dismiss();
    }
    const res = evaluatePhoneticTyping(value, word);
    setVerdict(res.verdict);
    onSubmit(res);
  };

  const handleClear = () => {
    if (disabled) return;
    Haptics.selectionAsync();
    setValue("");
  };

  let inputBorderColor: string = isFocused ? theme.primary : theme.border;
  let inputBgColor: string = theme.surfaceElevated;

  if (disabled && verdict) {
    if (verdict === "exact") {
      inputBorderColor = theme.olive;
      inputBgColor = theme.oliveSoft;
    } else if (verdict === "almost") {
      inputBorderColor = theme.saffron;
      inputBgColor = theme.surfaceElevated;
    } else {
      inputBorderColor = theme.error;
      inputBgColor = theme.primarySoft;
    }
  }

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.promptCard,
          isKeyboardVisible && styles.promptCardCompact,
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

      <View
        style={[
          styles.inputRow,
          {
            backgroundColor: inputBgColor,
            borderColor: inputBorderColor,
            borderWidth: isFocused || (disabled && verdict) ? 2 : 1.2,
          },
        ]}
      >
        <TextInput
          value={value}
          onChangeText={setValue}
          editable={!disabled}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          placeholder="Typ in Surayt..."
          placeholderTextColor={theme.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          spellCheck={false}
          returnKeyType="done"
          submitBehavior={keepKeyboardOpen ? "submit" : "blurAndSubmit"}
          onSubmitEditing={handleCheck}
          style={[styles.inputField, { color: theme.textPrimary }]}
        />

        {value.length > 0 && !disabled && (
          <Pressable
            onPress={handleClear}
            hitSlop={10}
            accessibilityLabel="Wis invoer"
            style={[styles.clearBtn, { backgroundColor: theme.surface }]}
          >
            <X size={14} color={theme.textSecondary} />
          </Pressable>
        )}
      </View>

      {!examMode && (
        <Text style={[styles.helperText, { color: theme.textMuted }]}>
          Bijv. slomo of shlomo — accenten niet nodig
        </Text>
      )}

      {!disabled && (
        <Pressable
          disabled={!canCheck}
          onPress={handleCheck}
          style={[
            styles.checkBtn,
            {
              backgroundColor: canCheck ? theme.primary : theme.surface,
              borderColor: canCheck ? theme.primary : theme.border,
              borderWidth: canCheck ? 0 : 1,
            },
          ]}
        >
          <Text
            style={[
              styles.checkBtnText,
              { color: canCheck ? "#FFFFFF" : theme.textMuted },
            ]}
          >
            Controleer
          </Text>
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
  promptCardCompact: {
    paddingVertical: 14,
    marginBottom: 10,
  },
  promptNl: {
    fontFamily: "NotoSans-Bold",
    fontSize: 22,
    textAlign: "center",
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  inputField: {
    flex: 1,
    paddingVertical: 14,
    fontFamily: "NotoSans-Regular",
    fontSize: 16,
  },
  clearBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  helperText: {
    fontFamily: "NotoSans-Regular",
    fontSize: 12,
    marginBottom: 14,
    paddingHorizontal: 4,
  },
  checkBtn: {
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: "center",
    marginTop: 4,
  },
  checkBtnText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 16,
  },
});
