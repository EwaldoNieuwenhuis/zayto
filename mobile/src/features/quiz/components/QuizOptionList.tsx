import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { CheckCircle2, XCircle } from "lucide-react-native";
import { useSuryoyeTheme } from "../../../theme/colors";
import { containsSyriacScript, padSertoText } from "../../../theme/typography";
import { cleanSertoDisplay } from "../../../engine/suraytLinguistics";

export interface QuizOptionItem {
  id: string;
  wordId: string;
  labelPrimary: string;
  isCorrect: boolean;
}

interface QuizOptionListProps {
  options: QuizOptionItem[];
  isAnswered?: boolean;
  selectedOptionId?: string | null;
  examMode?: boolean;
  onSelect: (option: QuizOptionItem) => void;
}

export const QuizOptionList: React.FC<QuizOptionListProps> = ({
  options,
  isAnswered = false,
  selectedOptionId = null,
  examMode = false,
  onSelect,
}) => {
  const theme = useSuryoyeTheme();

  return (
    <View style={styles.optionsList}>
      {options.map((opt) => {
        const isSelected = selectedOptionId === opt.id;
        let bg: string = theme.surfaceElevated;
        let border: string = theme.border;
        let textColor: string = theme.textPrimary;

        if (!examMode && isAnswered) {
          if (opt.isCorrect) {
            bg = theme.oliveSoft;
            border = theme.olive;
            textColor = theme.olive;
          } else if (isSelected && !opt.isCorrect) {
            bg = theme.primarySoft;
            border = theme.error;
            textColor = theme.error;
          }
        }

        const isSyriac = containsSyriacScript(opt.labelPrimary);

        return (
          <Pressable
            key={opt.id}
            disabled={!examMode && isAnswered}
            onPress={() => onSelect(opt)}
            style={({ pressed }) => [
              styles.optionBtn,
              examMode && styles.optionBtnExam,
              {
                backgroundColor: bg,
                borderColor: border,
                borderWidth:
                  !examMode && isAnswered && (opt.isCorrect || isSelected)
                    ? 2
                    : 1.2,
                opacity: (!isAnswered || examMode) && pressed ? 0.85 : 1,
              },
            ]}
          >
            <Text
              selectable={!examMode}
              style={[
                isSyriac ? styles.optionTextSerto : styles.optionText,
                examMode && styles.optionTextCenter,
                { color: textColor },
              ]}
            >
              {isSyriac
                ? padSertoText(cleanSertoDisplay(opt.labelPrimary))
                : opt.labelPrimary}
            </Text>

            {!examMode && isAnswered && opt.isCorrect && (
              <CheckCircle2 size={20} color={theme.olive} />
            )}
            {!examMode && isAnswered && isSelected && !opt.isCorrect && (
              <XCircle size={20} color={theme.error} />
            )}
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  optionsList: { gap: 10 },
  optionBtn: {
    minHeight: 54,
    borderRadius: 15,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  optionBtnExam: {
    justifyContent: "center",
    paddingVertical: 16,
  },
  optionText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 16,
    flex: 1,
    paddingRight: 8,
  },
  optionTextCenter: {
    textAlign: "center",
    paddingRight: 0,
  },
  optionTextSerto: {
    fontFamily: "NotoSansSyriacWestern-Regular",
    fontSize: 24,
    lineHeight: 38,
    writingDirection: "rtl",
    includeFontPadding: true,
    paddingHorizontal: 6,
    flex: 1,
  },
});
