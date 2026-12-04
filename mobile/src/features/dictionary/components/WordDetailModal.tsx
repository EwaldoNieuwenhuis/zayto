import React from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import { BookOpen, BookText, Volume2, X } from "lucide-react-native";
import type {
  DictionaryWordEntry,
  WordDetailContext,
} from "../../../core/db/repositories/WordRepository";
import type { WordRow } from "../../../db/schema";
import { suraytAudio } from "../../../engine/audio";
import { cleanLatinDisplay, cleanSertoDisplay } from "../../../engine/suraytLinguistics";
import { useSuryoyeTheme } from "../../../theme/colors";
import { getSertoTextStyle, padSertoText, SURAYT_FONTS } from "../../../theme/typography";
import { formatGenderNl, formatLessonSectionTitle } from "../dictionaryModel";

interface WordDetailModalProps {
  entry: DictionaryWordEntry | null;
  context: WordDetailContext | null;
  onClose: () => void;
  onOpenConjugations: (word: WordRow) => void;
  onSelectRelatedWord: (wordId: string) => void;
}

/**
 * Bottom-sheet modal presenting verified dictionary context for a tapped word:
 * vocalized Serto, Latin transliteration, Dutch meaning, SRS mastery state,
 * verified grammar attributes (gender, plural, root), conjugations, examples, and related words.
 */
export const WordDetailModal: React.FC<WordDetailModalProps> = ({
  entry,
  context,
  onClose,
  onOpenConjugations,
  onSelectRelatedWord,
}) => {
  const theme = useSuryoyeTheme();

  if (!entry) return null;

  const { word, lessonTitleNl, lessonOrderIndex, learningState, repetitions, hasConjugations } =
    entry;

  const sertoDisplay = padSertoText(cleanSertoDisplay(word.suraytSerto));
  const latinDisplay = cleanLatinDisplay(word.suraytLat);
  const genderLabel = formatGenderNl(word.gender);
  const lessonLabel =
    lessonOrderIndex !== null ? formatLessonSectionTitle(lessonTitleNl, lessonOrderIndex) : null;

  const statusLabel =
    learningState === "mastered"
      ? `Beheerst (${repetitions}x herhaald)`
      : learningState === "learning"
        ? `In oefening (${repetitions}x herhaald)`
        : "Nog niet geoefend";

  const statusColors =
    learningState === "mastered"
      ? { bg: theme.oliveSoft, text: theme.success }
      : learningState === "learning"
        ? { bg: theme.goldSoft, text: theme.terracotta }
        : { bg: theme.surface, text: theme.textMuted };

  const heroSertoStyle = getSertoTextStyle("xl", false);
  const detailSertoStyle = getSertoTextStyle("sm", false);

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
          <View style={styles.topRow}>
            <View style={[styles.statusBadge, { backgroundColor: statusColors.bg }]}>
              <Text style={[styles.statusBadgeText, { color: statusColors.text }]}>
                {statusLabel}
              </Text>
            </View>
            <View style={styles.topActions}>
              {Boolean(word.audioUrl || word.audioAltUrl) && (
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    suraytAudio.playPronunciation(word.id, word.audioUrl, 1.0, word.audioAltUrl);
                  }}
                  style={[styles.audioBtn, { backgroundColor: theme.primarySoft }]}
                  accessibilityRole="button"
                  accessibilityLabel="Beluister uitspraak"
                >
                  <Volume2 size={18} color={theme.primary} />
                </Pressable>
              )}
              <Pressable
                onPress={onClose}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Sluiten"
              >
                <X size={22} color={theme.textSecondary} />
              </Pressable>
            </View>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <View style={styles.heroBlock}>
              {sertoDisplay.length > 0 && (
                <Text style={[heroSertoStyle, styles.heroSerto, { color: theme.textPrimary }]}>
                  {sertoDisplay}
                </Text>
              )}
              <Text style={[styles.heroLatin, { color: theme.textSecondary }]}>{latinDisplay}</Text>
              <Text style={[styles.heroNl, { color: theme.textPrimary }]}>
                {word.translationNl}
              </Text>
            </View>

            <View
              style={[
                styles.metaCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              {genderLabel && (
                <View style={styles.metaLine}>
                  <Text style={[styles.metaKey, { color: theme.textMuted }]}>Geslacht</Text>
                  <Text style={[styles.metaVal, { color: theme.textPrimary }]}>{genderLabel}</Text>
                </View>
              )}

              {Boolean(word.pluralLat || word.pluralSerto) && (
                <View style={styles.metaLine}>
                  <Text style={[styles.metaKey, { color: theme.textMuted }]}>Meervoud</Text>
                  <View style={styles.pluralValue}>
                    {word.pluralLat ? (
                      <Text style={[styles.metaVal, { color: theme.textPrimary }]}>
                        {cleanLatinDisplay(word.pluralLat)}
                      </Text>
                    ) : null}
                    {word.pluralSerto ? (
                      <Text style={[detailSertoStyle, { color: theme.textPrimary }]}>
                        {padSertoText(cleanSertoDisplay(word.pluralSerto))}
                      </Text>
                    ) : null}
                  </View>
                </View>
              )}

              {Boolean(word.rootRadicals) && (
                <View style={styles.metaLine}>
                  <Text style={[styles.metaKey, { color: theme.textMuted }]}>Wortel</Text>
                  <Text style={[styles.metaVal, { color: theme.textPrimary }]}>
                    {word.rootRadicals}
                  </Text>
                </View>
              )}

              <View style={styles.metaLine}>
                <Text style={[styles.metaKey, { color: theme.textMuted }]}>Niveau</Text>
                <Text style={[styles.metaVal, { color: theme.textPrimary }]}>{word.cefrLevel}</Text>
              </View>

              {lessonLabel && (
                <View style={styles.metaLine}>
                  <Text style={[styles.metaKey, { color: theme.textMuted }]}>Les</Text>
                  <Text
                    style={[styles.metaVal, { color: theme.textPrimary, flex: 1, textAlign: "right" }]}
                    numberOfLines={2}
                  >
                    {lessonLabel}
                  </Text>
                </View>
              )}
            </View>

            {hasConjugations && (
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  onOpenConjugations(word);
                }}
                accessibilityRole="button"
                accessibilityLabel="Bekijk vervoegingen"
                style={({ pressed }) => [
                  styles.conjugationBtn,
                  {
                    backgroundColor: theme.oliveSoft,
                    borderColor: theme.olive,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <BookText size={16} color={theme.olive} />
                <Text style={[styles.conjugationBtnText, { color: theme.olive }]}>
                  Bekijk werkwoordvervoegingen
                </Text>
              </Pressable>
            )}

            {context && context.exampleSentences.length > 0 && (
              <View style={styles.sectionBlock}>
                <View style={styles.sectionTitleRow}>
                  <BookOpen size={14} color={theme.primary} />
                  <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
                    Voorbeeldzinnen
                  </Text>
                </View>
                {context.exampleSentences.map((sentence) => (
                  <View
                    key={sentence.id}
                    style={[
                      styles.sentenceCard,
                      { backgroundColor: theme.surface, borderColor: theme.border },
                    ]}
                  >
                    <View style={styles.sentenceTextWrap}>
                      {sentence.suraytSerto ? (
                        <Text
                          style={[
                            detailSertoStyle,
                            styles.sentenceSerto,
                            { color: theme.textPrimary },
                          ]}
                        >
                          {padSertoText(cleanSertoDisplay(sentence.suraytSerto))}
                        </Text>
                      ) : null}
                      <Text style={[styles.sentenceLat, { color: theme.textSecondary }]}>
                        {sentence.suraytLat}
                      </Text>
                      <Text style={[styles.sentenceNl, { color: theme.textPrimary }]}>
                        {sentence.translationNl}
                      </Text>
                    </View>
                    {Boolean(sentence.audioUrl || sentence.audioAltUrl) && (
                      <Pressable
                        onPress={() => {
                          Haptics.selectionAsync();
                          suraytAudio.playPronunciation(
                            sentence.id,
                            sentence.audioUrl,
                            1.0,
                            sentence.audioAltUrl
                          );
                        }}
                        style={[styles.sentenceAudioBtn, { backgroundColor: theme.surfaceElevated }]}
                        accessibilityRole="button"
                        accessibilityLabel="Beluister voorbeeldzin"
                      >
                        <Volume2 size={15} color={theme.primary} />
                      </Pressable>
                    )}
                  </View>
                ))}
              </View>
            )}

            {context && context.relatedWords.length > 0 && (
              <View style={styles.sectionBlock}>
                <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
                  Verwante woorden
                </Text>
                <View style={styles.relatedWrap}>
                  {context.relatedWords.map((related) => (
                    <Pressable
                      key={related.id}
                      onPress={() => {
                        Haptics.selectionAsync();
                        onSelectRelatedWord(related.id);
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
                      <Text style={[styles.relatedNl, { color: theme.textPrimary }]}>
                        {related.translationNl}
                      </Text>
                      <Text style={[styles.relatedLat, { color: theme.textSecondary }]}>
                        {cleanLatinDisplay(related.suraytLat)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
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
    paddingTop: 16,
    paddingHorizontal: 18,
    paddingBottom: 24,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusBadgeText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
  },
  topActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  audioBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    paddingBottom: 18,
    gap: 14,
  },
  heroBlock: {
    alignItems: "flex-start",
    gap: 3,
  },
  heroSerto: {
    textAlign: "right",
    alignSelf: "flex-start",
  },
  heroLatin: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 16,
  },
  heroNl: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 20,
    marginTop: 2,
  },
  metaCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  metaLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  metaKey: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
  },
  metaVal: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
  },
  pluralValue: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  conjugationBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  conjugationBtnText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
  },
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
  sentenceCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  sentenceTextWrap: {
    flex: 1,
    gap: 2,
  },
  sentenceSerto: {
    textAlign: "right",
    alignSelf: "flex-start",
  },
  sentenceLat: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
  },
  sentenceNl: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
  },
  sentenceAudioBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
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
  relatedNl: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
  },
  relatedLat: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 11,
  },
});
