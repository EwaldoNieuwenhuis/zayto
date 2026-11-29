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
 * with Android-safe Serto typography and tap-to-play audio on rows containing recordings.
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
        const rowAudios = row.flatMap((c) => c.audios);
        const primaryAudio = rowAudios[0] ?? null;
        const altAudio = rowAudios[1] ?? null;
        const isHeader = rowIdx === 0 && nonEmptyRows.length > 1 && rowAudios.length === 0;

        const rowContent = (
          <View
            style={[
              styles.row,
              isHeader && { backgroundColor: theme.surface },
              rowIdx < nonEmptyRows.length - 1 && {
                borderBottomColor: theme.border,
                borderBottomWidth: StyleSheet.hairlineWidth,
              },
            ]}
          >
            <View style={styles.cellsWrap}>
              {row.map((cell, cellIdx) => {
                if (!cell.text.trim()) return null;
                const isSerto = containsSyriacScript(cell.text);
                return (
                  <View key={`${tableKey}_r${rowIdx}_c${cellIdx}`} style={styles.cell}>
                    <Text
                      style={[
                        isSerto
                          ? styles.cellSerto
                          : isHeader
                            ? styles.cellHeader
                            : styles.cellLatin,
                        { color: isHeader ? theme.textSecondary : theme.textPrimary },
                      ]}
                    >
                      {isSerto ? padSertoText(cell.text) : cell.text}
                    </Text>
                  </View>
                );
              })}
            </View>

            {primaryAudio && (
              <View style={[styles.audioBadge, { backgroundColor: theme.primarySoft }]}>
                <Volume2 size={14} color={theme.primary} />
              </View>
            )}
          </View>
        );

        if (!primaryAudio) {
          return <View key={`${tableKey}_r${rowIdx}`}>{rowContent}</View>;
        }

        return (
          <Pressable
            key={`${tableKey}_r${rowIdx}`}
            onPress={() => {
              Haptics.selectionAsync();
              suraytAudio.playPronunciation(`${tableKey}_r${rowIdx}`, primaryAudio, 1.0, altAudio);
            }}
            style={({ pressed }) => ({ opacity: pressed ? 0.78 : 1 })}
          >
            {rowContent}
          </Pressable>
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
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 8,
  },
  cellsWrap: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  cell: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 72,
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
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
});
