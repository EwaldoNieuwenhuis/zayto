import React, { useMemo } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Volume2, X } from "lucide-react-native";
import { VerbConjugationRow, WordRow } from "../../../db/schema";
import { suraytAudio } from "../../../engine/audio";
import { useSuryoyeTheme } from "../../../theme/colors";
import { padSertoText, SURAYT_FONTS } from "../../../theme/typography";

interface VerbConjugationModalProps {
  word: WordRow | null;
  conjugations: VerbConjugationRow[];
  onClose: () => void;
}

/**
 * Bottom-sheet modal displaying Surcofo verb conjugation tables grouped by tense.
 */
export const VerbConjugationModal: React.FC<VerbConjugationModalProps> = ({
  word,
  conjugations,
  onClose,
}) => {
  const theme = useSuryoyeTheme();

  const groupedByTense = useMemo(() => {
    const map = new Map<string, VerbConjugationRow[]>();
    for (const row of conjugations) {
      const existing = map.get(row.tense) ?? [];
      existing.push(row);
      map.set(row.tense, existing);
    }
    return Array.from(map.entries());
  }, [conjugations]);

  if (!word) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.sheet,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
          ]}
        >
          <View style={styles.headerRow}>
            <View style={styles.headerMeta}>
              <Text style={[styles.verbTitle, { color: theme.textPrimary }]}>{word.suraytLat}</Text>
              <Text style={[styles.verbNl, { color: theme.textSecondary }]}>
                {word.translationNl}
              </Text>
            </View>
            {Boolean(word.audioUrl || word.audioAltUrl) && (
              <Pressable
                onPress={() =>
                  suraytAudio.playPronunciation(word.id, word.audioUrl, 1.0, word.audioAltUrl)
                }
                style={[styles.audioBtn, { backgroundColor: theme.primarySoft }]}
                accessibilityLabel="Beluister werkwoord"
              >
                <Volume2 size={17} color={theme.primary} />
              </Pressable>
            )}
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Sluiten">
              <X size={22} color={theme.textSecondary} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            {groupedByTense.map(([tense, rows]) => (
              <View key={tense} style={styles.tenseBlock}>
                <Text style={[styles.tenseTitle, { color: theme.primary }]}>
                  {tense.toUpperCase()}
                </Text>
                <View
                  style={[
                    styles.tableCard,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  {rows.map((r, idx) => (
                    <View
                      key={`${tense}_${r.person}_${idx}`}
                      style={[
                        styles.row,
                        idx < rows.length - 1 && {
                          borderBottomColor: theme.border,
                          borderBottomWidth: StyleSheet.hairlineWidth,
                        },
                      ]}
                    >
                      <Text style={[styles.personCol, { color: theme.textMuted }]}>{r.person}</Text>
                      <Text style={[styles.latCol, { color: theme.textPrimary }]}>
                        {r.suraytLat}
                      </Text>
                      <Text style={[styles.sertoCol, { color: theme.textPrimary }]}>
                        {padSertoText(r.suraytSerto)}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.48)",
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "84%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingTop: 18,
    paddingHorizontal: 18,
    paddingBottom: 24,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 14,
  },
  headerMeta: { flex: 1 },
  verbTitle: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 19 },
  verbNl: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 13, marginTop: 2 },
  audioBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    paddingBottom: 16,
    gap: 14,
  },
  tenseBlock: {
    gap: 6,
  },
  tenseTitle: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
    letterSpacing: 0.8,
  },
  tableCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  personCol: {
    width: 58,
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
  },
  latCol: {
    flex: 1,
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 14,
  },
  sertoCol: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 21,
    lineHeight: 34,
    paddingHorizontal: 6,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
});
