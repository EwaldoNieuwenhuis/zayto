import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Volume2 } from "lucide-react-native";
import { useSuryoyeTheme } from "../../../theme/colors";
import { WordRow } from "../../../db/schema";
import { DualScriptText } from "../../../components/typography/DualScriptText";

interface LessonIntroCardProps {
  word: WordRow;
  showLatin: boolean;
  onPlayAudio: (rate: number) => void;
}

export const LessonIntroCard: React.FC<LessonIntroCardProps> = ({
  word,
  showLatin,
  onPlayAudio,
}) => {
  const theme = useSuryoyeTheme();

  return (
    <View
      style={[
        styles.introCard,
        { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
      ]}
    >
      <DualScriptText
        serto={word.suraytSerto}
        latin={showLatin ? word.suraytLat : " "}
        variant="hero"
        bold
        align="center"
      />

      <View style={[styles.divider, { backgroundColor: theme.border }]} />

      <Text style={[styles.introTranslation, { color: theme.textPrimary }]}>
        {word.translationNl}
      </Text>

      {word.pluralLat && (
        <Text style={[styles.pluralHint, { color: theme.textMuted }]}>
          Meervoud: {word.pluralLat}
        </Text>
      )}

      <View style={styles.audioControlsRow}>
        <Pressable
          onPress={() => onPlayAudio(0.75)}
          accessibilityLabel="Langzaam afspelen"
          style={({ pressed }) => [
            styles.audioCircleSecondary,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              opacity: pressed ? 0.82 : 1,
            },
          ]}
        >
          <Text style={[styles.slowRateLabel, { color: theme.textSecondary }]}>0.75x</Text>
        </Pressable>

        <Pressable
          onPress={() => onPlayAudio(1.0)}
          accessibilityLabel="Beluister uitspraak"
          style={({ pressed }) => [
            styles.audioCirclePrimary,
            {
              backgroundColor: theme.primary,
              opacity: pressed ? 0.88 : 1,
              transform: [{ scale: pressed ? 0.95 : 1 }],
            },
          ]}
        >
          <Volume2 size={26} color="#FFFFFF" />
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  introCard: {
    borderRadius: 24,
    borderWidth: 1,
    paddingVertical: 32,
    paddingHorizontal: 22,
    alignItems: "center",
  },
  divider: { width: "45%", height: 1, marginVertical: 20 },
  introTranslation: {
    width: "100%",
    fontFamily: "NotoSans-Bold",
    fontSize: 23,
    lineHeight: 32,
    textAlign: "center",
    includeFontPadding: true,
  },
  pluralHint: { fontFamily: "NotoSans-Regular", fontSize: 13, marginTop: 6 },
  audioControlsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 18,
    marginTop: 28,
  },
  audioCirclePrimary: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },
  audioCircleSecondary: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  slowRateLabel: { fontFamily: "NotoSans-Bold", fontSize: 11 },
});
