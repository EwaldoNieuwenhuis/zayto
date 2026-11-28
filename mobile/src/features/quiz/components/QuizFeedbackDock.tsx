import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ArrowRight, CheckCircle2, RotateCcw } from "lucide-react-native";
import { useSuryoyeTheme } from "../../../theme/colors";
import { padSertoText } from "../../../theme/typography";
import { cleanSertoDisplay } from "../../../engine/suraytLinguistics";
import { SentenceRow, WordRow } from "../../../db/schema";

interface QuizFeedbackDockProps {
  isCorrect: boolean;
  earnedXp: number;
  feedbackNote?: string | null;
  word: WordRow;
  dialogueSentence?: SentenceRow;
  prefixLabel?: string;
  onNext: () => void;
}

export const QuizFeedbackDock: React.FC<QuizFeedbackDockProps> = ({
  isCorrect,
  earnedXp,
  feedbackNote,
  word,
  dialogueSentence,
  prefixLabel = "Juiste antwoord: ",
  onNext,
}) => {
  const theme = useSuryoyeTheme();

  return (
    <View>
      <View style={styles.feedbackRow}>
        {isCorrect ? (
          <CheckCircle2 size={18} color={theme.olive} />
        ) : (
          <RotateCcw size={18} color={theme.error} />
        )}
        <Text
          style={[
            styles.feedbackText,
            { color: isCorrect ? theme.olive : theme.error },
          ]}
        >
          {isCorrect ? (
            feedbackNote ?? `Goed! +${earnedXp} XP`
          ) : dialogueSentence ? (
            `Juiste zin: ${dialogueSentence.suraytLat}`
          ) : (
            <>
              {prefixLabel}
              <Text style={styles.feedbackSerto}>
                {padSertoText(cleanSertoDisplay(word.suraytSerto))}
              </Text>
              {` · ${word.suraytLat} (${word.translationNl})`}
            </>
          )}
        </Text>
      </View>

      <Pressable
        onPress={onNext}
        style={[
          styles.primaryBtn,
          { backgroundColor: isCorrect ? theme.olive : theme.primary },
        ]}
      >
        <Text style={styles.primaryBtnText}>Volgende</Text>
        <ArrowRight size={18} color="#FFFFFF" />
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  feedbackRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  feedbackText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 14,
    flex: 1,
  },
  feedbackSerto: {
    fontFamily: "NotoSansSyriacWestern-Regular",
    fontSize: 22,
    writingDirection: "rtl",
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderRadius: 14,
  },
  primaryBtnText: {
    fontFamily: "NotoSans-Bold",
    color: "#FFFFFF",
    fontSize: 16,
  },
});
