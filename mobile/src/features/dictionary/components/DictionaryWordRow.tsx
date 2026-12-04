import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronRight, Volume2 } from "lucide-react-native";
import type { DictionaryWordEntry } from "../../../core/db/repositories/WordRepository";
import { cleanLatinDisplay, cleanSertoDisplay } from "../../../engine/suraytLinguistics";
import { useSuryoyeTheme } from "../../../theme/colors";
import { getSertoTextStyle, padSertoText, SURAYT_FONTS } from "../../../theme/typography";
import { shouldStackSertoRow } from "../dictionaryModel";

interface DictionaryWordRowProps {
  entry: DictionaryWordEntry;
  onPressRow: (entry: DictionaryWordEntry) => void;
  onPressAudio: (entry: DictionaryWordEntry) => void;
}

/**
 * Clean, high-contrast dictionary row without redundant pill clutter.
 * Uses a compact two-column LTR/RTL layout for single words and automatically
 * stacks synonym pairs or longer Serto forms onto a full-width line so Serto
 * never truncates with ellipses.
 */
export const DictionaryWordRow: React.FC<DictionaryWordRowProps> = React.memo(
  ({ entry, onPressRow, onPressAudio }) => {
    const theme = useSuryoyeTheme();
    const { word, learningState } = entry;

    const cleanedSerto = cleanSertoDisplay(word.suraytSerto);
    const sertoText = padSertoText(cleanedSerto);
    const latinText = cleanLatinDisplay(word.suraytLat);
    const isStacked = shouldStackSertoRow(cleanedSerto);

    const statusBarColor =
      learningState === "mastered"
        ? theme.success
        : learningState === "learning"
          ? theme.saffron
          : "transparent";

    const sertoStyle = getSertoTextStyle("sm", false);

    return (
      <Pressable
        onPress={() => onPressRow(entry)}
        accessibilityRole="button"
        accessibilityLabel={`${word.translationNl}, ${latinText}`}
        style={({ pressed }) => [
          styles.rowCard,
          {
            backgroundColor: theme.surfaceElevated,
            borderColor: theme.border,
            opacity: pressed ? 0.88 : 1,
          },
        ]}
      >
        <View style={[styles.statusAccent, { backgroundColor: statusBarColor }]} />

        {isStacked ? (
          <View style={styles.stackedContent}>
            <Text style={[styles.primaryNl, { color: theme.textPrimary }]} numberOfLines={2}>
              {word.translationNl}
            </Text>
            <Text style={[styles.secondaryLat, { color: theme.textSecondary }]} numberOfLines={2}>
              {latinText}
            </Text>
            {sertoText.length > 0 && (
              <Text style={[sertoStyle, styles.sertoStacked, { color: theme.textPrimary }]}>
                {sertoText}
              </Text>
            )}
          </View>
        ) : (
          <View style={styles.twoColContent}>
            <View style={styles.leftCol}>
              <Text style={[styles.primaryNl, { color: theme.textPrimary }]} numberOfLines={1}>
                {word.translationNl}
              </Text>
              <Text style={[styles.secondaryLat, { color: theme.textSecondary }]} numberOfLines={1}>
                {latinText}
              </Text>
            </View>

            {sertoText.length > 0 && (
              <View style={styles.rightCol}>
                <Text style={[sertoStyle, styles.sertoInline, { color: theme.textPrimary }]}>
                  {sertoText}
                </Text>
              </View>
            )}
          </View>
        )}

        <View style={styles.actionsCol}>
          {Boolean(word.audioUrl || word.audioAltUrl) && (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                onPressAudio(entry);
              }}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={`Beluister ${latinText}`}
              style={({ pressed }) => [
                styles.audioBtn,
                {
                  backgroundColor: theme.primarySoft,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Volume2 size={16} color={theme.primary} />
            </Pressable>
          )}
          <ChevronRight size={15} color={theme.textMuted} />
        </View>
      </Pressable>
    );
  }
);

DictionaryWordRow.displayName = "DictionaryWordRow";

const styles = StyleSheet.create({
  rowCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 7,
    paddingVertical: 9,
    paddingRight: 10,
    paddingLeft: 12,
    overflow: "hidden",
  },
  statusAccent: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 3.5,
  },
  twoColContent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    marginRight: 8,
  },
  leftCol: {
    flex: 1,
    paddingRight: 8,
  },
  rightCol: {
    alignItems: "flex-end",
    justifyContent: "center",
    maxWidth: "46%",
  },
  stackedContent: {
    flex: 1,
    marginRight: 10,
  },
  primaryNl: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: SURAYT_FONTS.latinBold,
  },
  secondaryLat: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: SURAYT_FONTS.latinRegular,
    marginTop: 1,
  },
  sertoInline: {
    textAlign: "right",
    paddingTop: 2,
    paddingBottom: 2,
  },
  sertoStacked: {
    textAlign: "right",
    alignSelf: "flex-end",
    marginTop: 4,
    paddingTop: 2,
    paddingBottom: 2,
  },
  actionsCol: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  audioBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});
