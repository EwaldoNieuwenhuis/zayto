import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import type { DictionaryWordEntry } from "../../../core/db/repositories/WordRepository";
import { suraytAudio } from "../../../engine/audio";
import { cleanLatinDisplay } from "../../../engine/suraytLinguistics";
import type { SuryoyeTheme } from "../../../theme/colors";
import { SURAYT_FONTS } from "../../../theme/typography";

interface WordDetailChipSectionProps {
  title: string;
  icon?: React.ReactNode;
  entries: DictionaryWordEntry[];
  showStatusDot?: boolean;
  theme: SuryoyeTheme;
  onSelectWord: (wordId: string) => void;
}

/**
 * Reusable chip grid section for navigating to component words ("Opgebouwd uit")
 * or lexically related words ("Verwante woorden") inside WordDetailModal.
 */
export const WordDetailChipSection: React.FC<WordDetailChipSectionProps> = ({
  title,
  icon,
  entries,
  showStatusDot = false,
  theme,
  onSelectWord,
}) => {
  if (entries.length === 0) return null;

  return (
    <View style={styles.sectionBlock}>
      <View style={styles.sectionTitleRow}>
        {icon}
        <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>{title}</Text>
      </View>
      <View style={styles.relatedWrap}>
        {entries.map((item) => {
          const dotColor =
            item.learningState === "mastered"
              ? theme.success
              : item.learningState === "learning"
                ? theme.saffron
                : theme.border;
          return (
            <Pressable
              key={item.word.id}
              onPress={() => {
                Haptics.selectionAsync();
                suraytAudio.stop();
                onSelectWord(item.word.id);
              }}
              style={({ pressed }) => [
                styles.relatedChip,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              {showStatusDot ? (
                <View style={styles.chipTitleRow}>
                  <View style={[styles.chipStatusDot, { backgroundColor: dotColor }]} />
                  <Text style={[styles.relatedNl, { color: theme.textPrimary }]}>
                    {item.word.translationNl}
                  </Text>
                </View>
              ) : (
                <Text style={[styles.relatedNl, { color: theme.textPrimary }]}>
                  {item.word.translationNl}
                </Text>
              )}
              <Text style={[styles.relatedLat, { color: theme.textSecondary }]}>
                {cleanLatinDisplay(item.word.suraytLat)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  sectionBlock: {
    gap: 8,
  },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  sectionTitle: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
  },
  relatedWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  relatedChip: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  chipStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  relatedNl: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
  },
  relatedLat: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 11,
  },
});
