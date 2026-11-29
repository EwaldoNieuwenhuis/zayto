import React from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Volume2, X } from "lucide-react-native";
import { AlphabetExampleItem, AlphabetLetterItem } from "../../../core/db/repositories";
import { suraytAudio } from "../../../engine/audio";
import { useSuryoyeTheme } from "../../../theme/colors";
import { padSertoText, SURAYT_FONTS } from "../../../theme/typography";

interface LetterDetailModalProps {
  letter: AlphabetLetterItem | null;
  onClose: () => void;
}

function ExampleRow({ example, itemKey }: { example: AlphabetExampleItem; itemKey: string }) {
  const theme = useSuryoyeTheme();
  const hasAudio = Boolean(example.audioUrl || example.audioAltUrl);

  return (
    <Pressable
      onPress={() => {
        if (hasAudio) {
          suraytAudio.playPronunciation(itemKey, example.audioUrl, 1.0, example.audioAltUrl);
        }
      }}
      style={({ pressed }) => [
        styles.exampleRow,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
          opacity: pressed && hasAudio ? 0.78 : 1,
        },
      ]}
    >
      <View style={styles.exampleLeft}>
        <Text style={[styles.exampleLatin, { color: theme.textPrimary }]}>{example.suraytLat}</Text>
        {Boolean(example.translationNl) && (
          <Text style={[styles.exampleNl, { color: theme.textSecondary }]}>
            {example.translationNl}
          </Text>
        )}
      </View>
      <View style={styles.exampleRight}>
        <Text style={[styles.exampleSerto, { color: theme.textPrimary }]}>
          {padSertoText(example.suraytSerto)}
        </Text>
        {hasAudio && (
          <View style={[styles.audioPill, { backgroundColor: theme.primarySoft }]}>
            <Volume2 size={15} color={theme.primary} />
          </View>
        )}
      </View>
    </Pressable>
  );
}

/**
 * Bottom-sheet detail modal for a single Surayt alphabet letter showing
 * its joining forms, Begadkefat pairs, phonetic notes, and spoken examples.
 */
export const LetterDetailModal: React.FC<LetterDetailModalProps> = ({ letter, onClose }) => {
  const theme = useSuryoyeTheme();

  if (!letter) return null;

  const isRightOnly = letter.joiningType === "right_only";
  const formCards = [
    { label: "Los", glyph: letter.sertoIsolated, example: "" },
    {
      label: "Begin",
      glyph: letter.sertoInitial || letter.sertoIsolated,
      example: letter.exampleInitialSerto,
    },
    {
      label: "Midden",
      glyph: isRightOnly ? "—" : letter.sertoMedial || "—",
      example: letter.exampleMedialSerto,
    },
    {
      label: "Einde",
      glyph: letter.sertoFinal || letter.sertoIsolated,
      example: letter.exampleFinalSerto,
    },
  ];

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
              <Text style={[styles.letterName, { color: theme.textPrimary }]}>
                {letter.nameLat}
              </Text>
              <Text style={[styles.letterSub, { color: theme.textSecondary }]}>
                {letter.latinUpper} / {letter.latinChar} · klank: {letter.phoneticValue}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Sluiten">
              <X size={22} color={theme.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
          >
            <View
              style={[
                styles.heroCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.heroGlyph, { color: theme.primary }]}>
                {padSertoText(letter.sertoIsolated)}
              </Text>
              <View style={styles.badgeRow}>
                <View
                  style={[
                    styles.infoBadge,
                    { backgroundColor: isRightOnly ? theme.terracottaSoft : theme.oliveSoft },
                  ]}
                >
                  <Text
                    style={[
                      styles.infoBadgeText,
                      { color: isRightOnly ? theme.terracotta : theme.olive },
                    ]}
                  >
                    {isRightOnly ? "Verbindt alleen rechts" : "Verbindt twee kanten"}
                  </Text>
                </View>
                {letter.isBegadkefat && (
                  <View style={[styles.infoBadge, { backgroundColor: theme.goldSoft }]}>
                    <Text style={[styles.infoBadgeText, { color: theme.textPrimary }]}>
                      Begadkefat
                    </Text>
                  </View>
                )}
              </View>

              {Boolean(letter.audioUrl || letter.audioAltUrl) && (
                <>
                  <Pressable
                    onPress={() =>
                      suraytAudio.playPronunciation(
                        letter.id,
                        letter.audioUrl,
                        1.0,
                        letter.audioAltUrl
                      )
                    }
                    style={({ pressed }) => [
                      styles.listenButton,
                      {
                        backgroundColor:
                          letter.audioKind === "example_word" ? theme.terracotta : theme.primary,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <Volume2 size={18} color="#FFFFFF" />
                    <Text style={styles.listenButtonText}>
                      {letter.audioKind === "example_word"
                        ? letter.audioExampleLabel
                          ? `Voorbeeldwoord: ${letter.audioExampleLabel}`
                          : "Beluister voorbeeldwoord"
                        : "Beluister letternaam"}
                    </Text>
                  </Pressable>
                  {letter.audioKind === "example_word" && (
                    <Text style={[styles.audioKindHint, { color: theme.textMuted }]}>
                      Uitgebreide Surayt-letter zonder losse letternaam-opname; het voorbeeldwoord
                      laat de klank horen.
                    </Text>
                  )}
                </>
              )}
            </View>

            <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>VERBINDINGSVORMEN</Text>
            <View style={styles.formsRow}>
              {formCards.map((form) => (
                <View
                  key={form.label}
                  style={[
                    styles.formCell,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.formLabel, { color: theme.textMuted }]}>{form.label}</Text>
                  <Text
                    style={[
                      form.glyph === "—" ? styles.formDash : styles.formGlyph,
                      { color: theme.textPrimary },
                    ]}
                  >
                    {form.glyph === "—" ? "—" : padSertoText(form.glyph)}
                  </Text>
                  {Boolean(form.example) && (
                    <Text style={[styles.formExample, { color: theme.textSecondary }]}>
                      {padSertoText(form.example)}
                    </Text>
                  )}
                </View>
              ))}
            </View>

            {Boolean(letter.pronunciationNoteNl) && (
              <>
                <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
                  UITSPRAAK & UITLEG
                </Text>
                <View
                  style={[
                    styles.noteCard,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.noteText, { color: theme.textPrimary }]}>
                    {letter.pronunciationNoteNl}
                  </Text>
                </View>
              </>
            )}

            {letter.begadkefatExamples.length > 0 && (
              <>
                <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
                  BEGADKEFAT (HARD & ZACHT)
                </Text>
                <View style={styles.exampleList}>
                  {letter.begadkefatExamples.map((ex, idx) => (
                    <ExampleRow
                      key={`${letter.id}_beg_${idx}`}
                      itemKey={`${letter.id}_beg_${idx}`}
                      example={ex}
                    />
                  ))}
                </View>
              </>
            )}

            {letter.examples.length > 0 && (
              <>
                <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
                  VOORBEELDWOORDEN
                </Text>
                <View style={styles.exampleList}>
                  {letter.examples.map((ex, idx) => (
                    <ExampleRow
                      key={`${letter.id}_ex_${idx}`}
                      itemKey={`${letter.id}_ex_${idx}`}
                      example={ex}
                    />
                  ))}
                </View>
              </>
            )}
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
    maxHeight: "86%",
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
    justifyContent: "space-between",
    marginBottom: 14,
  },
  headerMeta: {
    flex: 1,
    paddingRight: 12,
  },
  letterName: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 20,
  },
  letterSub: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 13,
    marginTop: 2,
  },
  scrollBody: {
    paddingBottom: 18,
  },
  heroCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 16,
    paddingHorizontal: 16,
    alignItems: "center",
    marginBottom: 16,
  },
  heroGlyph: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 58,
    lineHeight: 84,
    paddingHorizontal: 12,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginTop: 4,
  },
  infoBadge: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  infoBadgeText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
  },
  listenButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 14,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  listenButtonText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 14,
    color: "#FFFFFF",
  },
  audioKindHint: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
    marginTop: 8,
    paddingHorizontal: 8,
  },
  sectionTitle: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
    letterSpacing: 0.8,
    marginBottom: 8,
    marginTop: 8,
  },
  formsRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 10,
  },
  formCell: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: "center",
  },
  formLabel: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 10,
  },
  formGlyph: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 28,
    lineHeight: 44,
    paddingHorizontal: 6,
    includeFontPadding: true,
    writingDirection: "rtl",
    marginTop: 2,
  },
  formDash: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 20,
    lineHeight: 44,
    marginTop: 2,
  },
  formExample: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 17,
    lineHeight: 28,
    paddingHorizontal: 4,
    includeFontPadding: true,
    writingDirection: "rtl",
    marginTop: 2,
  },
  noteCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    marginBottom: 10,
  },
  noteText: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 14,
    lineHeight: 21,
  },
  exampleList: {
    gap: 8,
    marginBottom: 8,
  },
  exampleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  exampleLeft: {
    flex: 1,
    paddingRight: 10,
  },
  exampleLatin: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 15,
  },
  exampleNl: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 13,
    marginTop: 2,
  },
  exampleRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  exampleSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 23,
    lineHeight: 36,
    paddingHorizontal: 6,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  audioPill: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
});
