import React, { useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Volume2 } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { StudyTableCell } from "../../../core/db/repositories";
import { suraytAudio } from "../../../engine/audio";
import { useSuryoyeTheme } from "../../../theme/colors";
import { containsSyriacScript, SURAYT_FONTS } from "../../../theme/typography";
import { isPureSertoText, MixedScriptText } from "../../../components/typography/MixedScriptText";

interface StudyTableCardProps {
  table: StudyTableCell[][];
  tableKey: string;
  /** 'card' wraps in a bordered container (default); 'flat' uses hairline dividers for detail screens. */
  variant?: "card" | "flat";
}

const DATA_ROW_PREFIX_RE = /^(?:ev\.|mv\.|sg\.|pl\.|m\.|vr\.|f\.|[123]\.(?:\s*(?:m\.|vr\.|f\.|ev\.|mv\.))?)$/i;

function isLikelyHeaderRow(row: StudyTableCell[], totalRows: number): boolean {
  if (totalRows <= 1) return false;
  if (row.some((c) => c.audios.length > 0)) return false;
  if (row.some((c) => c.isHeader)) return true;
  // A row containing Syriac script is a data row, not a column header
  if (row.some((c) => containsSyriacScript(c.text))) return false;
  // A row starting with a grammatical row marker (ev., mv., 1., 2., 3.) is a data row
  const firstText = row.find((c) => c.text.trim().length > 0)?.text.trim() ?? "";
  if (!firstText || DATA_ROW_PREFIX_RE.test(firstText)) return false;
  return true;
}

function estimateColumnWidth(rows: StudyTableCell[][], colIdx: number): number {
  let maxChars = 0;
  let hasSerto = false;
  for (const row of rows) {
    const cell = row[colIdx];
    if (!cell) continue;
    const len = cell.text.trim().length;
    if (len > maxChars) maxChars = len;
    if (containsSyriacScript(cell.text)) hasSerto = true;
  }
  if (maxChars === 0) return 28;
  if (hasSerto) {
    return Math.min(210, Math.max(76, maxChars * 14 + 26));
  }
  if (maxChars <= 4) return 46;
  if (maxChars <= 10) return 86;
  if (maxChars <= 18) return 122;
  return Math.min(185, Math.max(134, maxChars * 7));
}

/**
 * Renders a Surayt grammar or culture table with Android-safe BiDi Serto typography,
 * fixed column alignment for wide matrices (5+ columns via horizontal scroll), and
 * independent per-cell tap-to-play audio for interactive study tables (Numbers 1.8.4, Clock 1.8.5).
 */
export const StudyTableCard: React.FC<StudyTableCardProps> = ({
  table,
  tableKey,
  variant = "card",
}) => {
  const theme = useSuryoyeTheme();

  const nonEmptyRows = useMemo(
    () => table.filter((row) => row.some((c) => c.text.trim().length > 0 || c.audios.length > 0)),
    [table]
  );

  const maxCols = useMemo(
    () => nonEmptyRows.reduce((acc, row) => Math.max(acc, row.length), 0),
    [nonEmptyRows]
  );

  const hasAnyTableAudio = useMemo(
    () => nonEmptyRows.some((row) => row.some((c) => c.audios.length > 0)),
    [nonEmptyRows]
  );

  const isWideMatrix = maxCols >= 5 && !hasAnyTableAudio;

  const colWidths = useMemo(() => {
    if (!isWideMatrix) return [];
    return Array.from({ length: maxCols }, (_, colIdx) => estimateColumnWidth(nonEmptyRows, colIdx));
  }, [isWideMatrix, maxCols, nonEmptyRows]);

  if (nonEmptyRows.length === 0) return null;

  const renderCellContent = (cell: StudyTableCell, isHeaderRow: boolean, cellKey: string) => {
    const trimmed = cell.text.trim();
    const isHeaderCell = isHeaderRow || Boolean(cell.isHeader);
    const primaryAudio = cell.audios[0] ?? null;
    const altAudio = cell.audios[1] ?? null;
    const pureSerto = isPureSertoText(trimmed);

    if (!trimmed && !primaryAudio) {
      return <Text style={[styles.emptyDash, { color: theme.textMuted }]}> </Text>;
    }

    const textNode = (
      <MixedScriptText
        text={trimmed}
        fontSize={isHeaderCell ? 12 : 13}
        lineHeight={isHeaderCell ? 17 : 19}
        bold={isHeaderCell}
        color={isHeaderCell ? theme.textSecondary : theme.textPrimary}
        sertoStyle={pureSerto ? styles.pureSertoCell : undefined}
      />
    );

    if (!primaryAudio) {
      return textNode;
    }

    return (
      <Pressable
        onPress={() => {
          Haptics.selectionAsync();
          suraytAudio.playPronunciation(cellKey, primaryAudio, 1.0, altAudio);
        }}
        style={({ pressed }) => [
          styles.audioCell,
          {
            backgroundColor: theme.surface,
            borderColor: theme.border,
            opacity: pressed ? 0.75 : 1,
          },
        ]}
        accessibilityLabel={`Beluister ${trimmed}`}
      >
        <View style={styles.audioCellTextWrap}>{textNode}</View>
        <View style={[styles.audioBadge, { backgroundColor: theme.primarySoft }]}>
          <Volume2 size={13} color={theme.primary} />
        </View>
      </Pressable>
    );
  };

  const containerStyle =
    variant === "flat"
      ? [styles.tableFlat, { borderTopColor: theme.border, borderBottomColor: theme.border }]
      : [styles.tableCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }];

  if (isWideMatrix) {
    return (
      <View style={containerStyle}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator
          contentContainerStyle={styles.matrixScrollContent}
        >
          <View>
            {nonEmptyRows.map((row, rowIdx) => {
              const isHeaderRow = rowIdx === 0 && isLikelyHeaderRow(row, nonEmptyRows.length);
              return (
                <View
                  key={`${tableKey}_r${rowIdx}`}
                  style={[
                    styles.matrixRow,
                    isHeaderRow && { backgroundColor: theme.surface },
                    rowIdx < nonEmptyRows.length - 1 && {
                      borderBottomColor: theme.border,
                      borderBottomWidth: StyleSheet.hairlineWidth,
                    },
                  ]}
                >
                  {Array.from({ length: maxCols }, (_, colIdx) => {
                    const cell = row[colIdx] ?? { text: "", audios: [] };
                    const cellKey = `${tableKey}_r${rowIdx}_c${colIdx}`;
                    const pureSerto = isPureSertoText(cell.text);
                    return (
                      <View
                        key={cellKey}
                        style={[
                          styles.matrixCell,
                          { width: colWidths[colIdx] },
                          pureSerto && styles.matrixCellRight,
                        ]}
                      >
                        {renderCellContent(cell, isHeaderRow, cellKey)}
                      </View>
                    );
                  })}
                </View>
              );
            })}
          </View>
        </ScrollView>
        <Text style={[styles.scrollHint, { color: theme.textMuted }]}>
          Veeg zijwaarts voor alle kolommen →
        </Text>
      </View>
    );
  }

  // Compact table (1 to 4 columns or interactive audio table): fixed flex columns without dropping empty cells
  return (
    <View style={containerStyle}>
      {nonEmptyRows.map((row, rowIdx) => {
        const isHeaderRow = rowIdx === 0 && isLikelyHeaderRow(row, nonEmptyRows.length);

        return (
          <View
            key={`${tableKey}_r${rowIdx}`}
            style={[
              styles.compactRow,
              isHeaderRow && { backgroundColor: theme.surface },
              rowIdx < nonEmptyRows.length - 1 && {
                borderBottomColor: theme.border,
                borderBottomWidth: StyleSheet.hairlineWidth,
              },
            ]}
          >
            {Array.from({ length: maxCols }, (_, colIdx) => {
              const cell = row[colIdx] ?? { text: "", audios: [] };
              const cellKey = `${tableKey}_r${rowIdx}_c${colIdx}`;
              const pureSerto = isPureSertoText(cell.text);
              return (
                <View
                  key={cellKey}
                  style={[
                    styles.compactCell,
                    pureSerto && styles.compactCellRight,
                  ]}
                >
                  {renderCellContent(cell, isHeaderRow, cellKey)}
                </View>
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
  tableFlat: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginTop: 8,
  },
  matrixScrollContent: {
    flexGrow: 1,
  },
  matrixRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  matrixCell: {
    paddingHorizontal: 6,
    justifyContent: "center",
  },
  matrixCellRight: {
    alignItems: "flex-end",
  },
  scrollHint: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 11,
    textAlign: "right",
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  compactRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  compactCell: {
    flex: 1,
    justifyContent: "center",
  },
  compactCellRight: {
    alignItems: "flex-end",
  },
  pureSertoCell: {
    fontSize: 19,
    lineHeight: 30,
  },
  emptyDash: {
    fontSize: 12,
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
  audioBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
});
