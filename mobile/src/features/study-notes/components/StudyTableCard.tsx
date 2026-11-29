import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Volume2 } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { StudyTableCell } from "../../../core/db/repositories";
import { suraytAudio } from "../../../engine/audio";
import { useSuryoyeTheme } from "../../../theme/colors";
import { containsSyriacScript, padSertoText, SURAYT_FONTS } from "../../../theme/typography";

interface StudyTableCardProps {
  table: StudyTableCell[][];
  tableKey: string;
}

/**
 * Renders a scraped Surayt grammar or culture table (including Numbers 1.8.4 and Clock 1.8.5)
 * with Android-safe Serto typography and independent per-cell tap-to-play audio so distinct
 * columns (e.g. Masculine vs. Feminine numbers) each play their own exact MP3 recording.
 */
export const StudyTableCard: React.FC<StudyTableCardProps> = ({ table, tableKey }) => {
  const theme = useSuryoyeTheme();
  const nonEmptyRows = table.filter((row) => row.some((c) => c.text.trim().length > 0));
  if (nonEmptyRows.length === 0) return null;

  return (
    <View
      style={[
        styles.tableCard,
        { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
      ]}
    >
      {nonEmptyRows.map((row, rowIdx) => {
        const hasAnyAudio = row.some((c) => c.audios.length > 0);
        const isHeader = rowIdx === 0 && nonEmptyRows.length > 1 && !hasAnyAudio;

        return (
          <View
            key={`${tableKey}_r${rowIdx}`}
            style={[
              styles.row,
              isHeader && { backgroundColor: theme.surface },
              rowIdx < nonEmptyRows.length - 1 && {
                borderBottomColor: theme.border,
                borderBottomWidth: StyleSheet.hairlineWidth,
              },
            ]}
          >
            {row.map((cell, cellIdx) => {
              if (!cell.text.trim()) return null;
              const isSerto = containsSyriacScript(cell.text);
              const primaryAudio = cell.audios[0] ?? null;
              const altAudio = cell.audios[1] ?? null;
              const cellKey = `${tableKey}_r${rowIdx}_c${cellIdx}`;

              const textNode = (
                <Text
                  style={[
                    isSerto ? styles.cellSerto : isHeader ? styles.cellHeader : styles.cellLatin,
                    { color: isHeader ? theme.textSecondary : theme.textPrimary },
                  ]}
                >
                  {isSerto ? padSertoText(cell.text) : cell.text}
                </Text>
              );

              if (!primaryAudio) {
                return (
                  <View key={cellKey} style={styles.cell}>
                    {textNode}
                  </View>
                );
              }

              return (
                <Pressable
                  key={cellKey}
                  onPress={() => {
                    Haptics.selectionAsync();
                    suraytAudio.playPronunciation(cellKey, primaryAudio, 1.0, altAudio);
                  }}
                  style={({ pressed }) => [
                    styles.cell,
                    styles.audioCell,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                  accessibilityLabel={`Beluister ${cell.text}`}
                >
                  <View style={styles.audioCellTextWrap}>{textNode}</View>
                  <View style={[styles.audioBadge, { backgroundColor: theme.primarySoft }]}>
                    <Volume2 size={13} color={theme.primary} />
                  </View>
                </Pressable>
              );
            })}
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  tableCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
    marginTop: 10,
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  cell: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 72,
  },
  audioCell: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 6,
    gap: 6,
  },
  audioCellTextWrap: {
    flex: 1,
  },
  cellHeader: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
  },
  cellLatin: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 13,
    lineHeight: 19,
  },
  cellSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 20,
    lineHeight: 32,
    paddingHorizontal: 6,
    includeFontPadding: true,
    writingDirection: "rtl",
    textAlign: "right",
  },
  audioBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
});
