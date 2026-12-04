import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronRight, Volume2 } from "lucide-react-native";
import type { DictionaryWordEntry } from "../../../core/db/repositories/WordRepository";
import type { SuryoyeTheme } from "../../../theme/colors";
import { getSertoTextStyle, SURAYT_FONTS } from "../../../theme/typography";
import type { PreparedDictionaryEntry } from "../dictionaryModel";

const SERTO_ROW_STYLE = getSertoTextStyle("sm", false);

interface DictionaryWordRowProps {
  item: PreparedDictionaryEntry;
  theme: SuryoyeTheme;
  primaryLanguage?: "nl" | "surayt";
  onPressRow: (entry: DictionaryWordEntry) => void;
  onPressAudio: (entry: DictionaryWordEntry) => void;
}

/**
 * Zero-allocation, high-contrast dictionary row driven by precomputed display fields.
 * Uses a compact two-column LTR/RTL layout for single words and automatically
 * stacks synonym pairs or longer Serto forms onto a full-width line so Serto
 * never truncates with ellipses.
 */
export const DictionaryWordRow: React.FC<DictionaryWordRowProps> = React.memo(
  ({ item, theme, primaryLanguage = "nl", onPressRow, onPressAudio }) => {
    const { entry, displaySerto, displayLatin, isStacked } = item;
    const { word, learningState } = entry;
    const primaryText = primaryLanguage === "surayt" ? displayLatin : word.translationNl;
    const secondaryText = primaryLanguage === "surayt" ? word.translationNl : displayLatin;

    const statusBarColor =
      learningState === "mastered"
        ? theme.success
        : learningState === "learning"
          ? theme.saffron
          : "transparent";

    return (
      <Pressable
        onPress={() => onPressRow(entry)}
        accessibilityRole="button"
        accessibilityLabel={`${primaryText}, ${secondaryText}`}
        style={({ pressed }) => [
          styles.rowCard,
          isStacked ? styles.rowCardStacked : styles.rowCardCompact,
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
              {primaryText}
            </Text>
            <Text style={[styles.secondaryLat, { color: theme.textSecondary }]} numberOfLines={2}>
              {secondaryText}
            </Text>
            {displaySerto.length > 0 && (
              <Text style={[SERTO_ROW_STYLE, styles.sertoStacked, { color: theme.textPrimary }]}>
                {displaySerto}
              </Text>
            )}
          </View>
        ) : (
          <View style={styles.twoColContent}>
            <View style={styles.leftCol}>
              <Text style={[styles.primaryNl, { color: theme.textPrimary }]} numberOfLines={1}>
                {primaryText}
              </Text>
              <Text style={[styles.secondaryLat, { color: theme.textSecondary }]} numberOfLines={1}>
                {secondaryText}
              </Text>
            </View>

            {displaySerto.length > 0 && (
              <View style={styles.rightCol}>
                <Text style={[SERTO_ROW_STYLE, styles.sertoInline, { color: theme.textPrimary }]}>
                  {displaySerto}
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
              accessibilityLabel={`Beluister ${displayLatin}`}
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
  rowCardCompact: {
    height: 62,
  },
  rowCardStacked: {
    minHeight: 118,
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
