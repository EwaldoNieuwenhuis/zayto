import React, { useCallback, useEffect, useRef } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Volume2, X } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { AlphabetExampleItem, AlphabetLetterItem } from "../../../core/db/repositories";
import { suraytAudio } from "../../../engine/audio";
import { useAudioPlaybackState } from "../../../engine/useAudioPlaybackState";
import { useSuryoyeTheme } from "../../../theme/colors";
import { padSertoText, SURAYT_FONTS } from "../../../theme/typography";
import {
  buildLetterJoiningForms,
  getCardAudioTarget,
  getLetterContrastTwin,
  getLetterPronunciationNoteNl,
  getLetterSoundSummaryNl,
  getLinkedVariants,
  getParentBaseLetter,
} from "../model/alphabetHubModel";
import { JoiningFormsSection } from "./JoiningFormsSection";

interface LetterDetailModalProps {
  letter: AlphabetLetterItem | null;
  allLetters: readonly AlphabetLetterItem[];
  onSelectLetter: (letter: AlphabetLetterItem) => void;
  onClose: () => void;
}

function ExampleRow({
  example,
  itemKey,
  isLoading,
  isPlaying,
  hasError,
}: {
  example: AlphabetExampleItem;
  itemKey: string;
  isLoading: boolean;
  isPlaying: boolean;
  hasError: boolean;
}) {
  const theme = useSuryoyeTheme();
  const hasAudio = Boolean(example.audioUrl || example.audioAltUrl);

  return (
    <Pressable
      disabled={!hasAudio}
      onPress={() => {
        if (hasAudio) {
          Haptics.selectionAsync();
          suraytAudio.togglePronunciation(itemKey, example.audioUrl, 1.0, example.audioAltUrl);
        }
      }}
      accessibilityRole={hasAudio ? "button" : "text"}
      accessibilityLabel={
        hasAudio
          ? `Beluister voorbeeldwoord ${example.suraytLat}, ${example.translationNl}`
          : `Voorbeeldwoord ${example.suraytLat}, ${example.translationNl}, geen audio`
      }
      style={({ pressed }) => [
        styles.exampleRow,
        {
          backgroundColor: theme.surface,
          borderColor: isPlaying ? theme.primary : theme.border,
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
        {hasError && (
          <Text
            style={[styles.audioErrorInline, { color: theme.error }]}
            accessibilityLiveRegion="polite"
          >
            Audio niet beschikbaar (controleer verbinding)
          </Text>
        )}
      </View>
      <View style={styles.exampleRight}>
        {Boolean(example.suraytSerto) && (
          <Text style={[styles.exampleSerto, { color: theme.textPrimary }]}>
            {padSertoText(example.suraytSerto)}
          </Text>
        )}
        {hasAudio ? (
          <View
            style={[
              styles.audioPill,
              { backgroundColor: isPlaying ? theme.primary : theme.primarySoft },
            ]}
          >
            {isLoading ? (
              <ActivityIndicator size="small" color={theme.primary} />
            ) : (
              <Volume2 size={15} color={isPlaying ? "#FFFFFF" : theme.primary} />
            )}
          </View>
        ) : (
          <Text style={[styles.noAudioTag, { color: theme.textMuted }]}>Geen opname</Text>
        )}
      </View>
    </Pressable>
  );
}

/**
 * Scrollable bottom-sheet detail modal for a Surayt alphabet letter.
 * Uses the sibling-backdrop Pressable pattern (matching WordDetailModal) so Android
 * vertical ScrollView gestures are never hijacked.
 */
export const LetterDetailModal: React.FC<LetterDetailModalProps> = ({
  letter,
  allLetters,
  onSelectLetter,
  onClose,
}) => {
  const theme = useSuryoyeTheme();
  const insets = useSafeAreaInsets();
  const audioState = useAudioPlaybackState();
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const letterId = letter?.id ?? null;

  useEffect(() => {
    scrollViewRef.current?.scrollTo({ y: 0, animated: false });
    suraytAudio.stop();
  }, [letterId]);

  const handleClose = useCallback(() => {
    suraytAudio.stop();
    onClose();
  }, [onClose]);

  if (!letter) return null;

  const joiningModel = buildLetterJoiningForms(letter);
  const soundSummary = getLetterSoundSummaryNl(letter);
  const pronunciationNote = getLetterPronunciationNoteNl(letter);
  const contrastTwin = getLetterContrastTwin(letter.orderSyriac);
  const audioTarget = getCardAudioTarget(letter);

  const isHeroLoading =
    Boolean(audioTarget) &&
    audioState.activeItemId === audioTarget?.itemKey &&
    audioState.status === "loading";
  const isHeroPlaying =
    Boolean(audioTarget) &&
    audioState.activeItemId === audioTarget?.itemKey &&
    audioState.status === "playing";
  const hasHeroError =
    Boolean(audioTarget) &&
    audioState.errorItemId === audioTarget?.itemKey &&
    audioState.status === "error";

  const parentBase = getParentBaseLetter(letter, allLetters);
  const familyRoot = parentBase ?? letter;
  const familyVariants = getLinkedVariants(familyRoot, allLetters);
  const familyMembers = familyVariants.length > 0 ? [familyRoot, ...familyVariants] : [];

  return (
    <Modal visible transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={handleClose}
          accessibilityRole="button"
          accessibilityLabel="Sluit letterdetails"
        />

        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.border,
              paddingBottom: Math.max(18, insets.bottom + 10),
            },
          ]}
        >
          <View style={styles.headerRow}>
            <View style={styles.headerMeta}>
              <Text
                style={[styles.letterName, { color: theme.textPrimary }]}
                accessibilityRole="header"
              >
                {letter.nameLat}
              </Text>
              <Text style={[styles.letterSub, { color: theme.textSecondary }]}>{soundSummary}</Text>
            </View>
            <Pressable
              onPress={handleClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Sluiten"
            >
              <X size={22} color={theme.textSecondary} />
            </Pressable>
          </View>

          {familyMembers.length > 1 && (
            <View style={styles.familyRow}>
              {familyMembers.map((member) => {
                const isActive = member.id === letter.id;
                return (
                  <Pressable
                    key={member.id}
                    onPress={() => {
                      Haptics.selectionAsync();
                      onSelectLetter(member);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                    accessibilityLabel={`Bekijk ${member.nameLat}, klank ${member.latinChar}`}
                    style={[
                      styles.familyChip,
                      {
                        backgroundColor: isActive ? theme.primary : theme.surface,
                        borderColor: isActive ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.familySerto,
                        { color: isActive ? "#FFFFFF" : theme.textPrimary },
                      ]}
                    >
                      {padSertoText(member.sertoIsolated)}
                    </Text>
                    <Text
                      style={[
                        styles.familyLabel,
                        { color: isActive ? "#FFFFFF" : theme.textSecondary },
                      ]}
                    >
                      {member.latinChar}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          <ScrollView
            ref={scrollViewRef}
            showsVerticalScrollIndicator
            nestedScrollEnabled
            contentContainerStyle={[
              styles.scrollBody,
              { paddingBottom: Math.max(24, insets.bottom + 16) },
            ]}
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
                    {
                      backgroundColor: joiningModel.isRightOnly
                        ? theme.terracottaSoft
                        : theme.oliveSoft,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.infoBadgeText,
                      { color: joiningModel.isRightOnly ? theme.terracotta : theme.olive },
                    ]}
                  >
                    {joiningModel.isRightOnly
                      ? "Alleen rechts verbindend"
                      : "Tweezijdig verbindend"}
                  </Text>
                </View>
                {letter.isBegadkefat && (
                  <View style={[styles.infoBadge, { backgroundColor: theme.goldSoft }]}>
                    <Text style={[styles.infoBadgeText, { color: theme.textPrimary }]}>
                      Hard en zacht paar
                    </Text>
                  </View>
                )}
              </View>

              {letter.isBegadkefat && (
                <Text style={[styles.badgeExplain, { color: theme.textSecondary }]}>
                  Een puntje onder of boven deze letter verandert de klank tussen hard en zacht.
                </Text>
              )}

              {audioTarget ? (
                <>
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      suraytAudio.togglePronunciation(
                        audioTarget.itemKey,
                        audioTarget.audioUrl,
                        1.0,
                        audioTarget.audioAltUrl
                      );
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={audioTarget.accessibilityLabelNl}
                    accessibilityState={{ busy: isHeroLoading }}
                    style={({ pressed }) => [
                      styles.listenButton,
                      {
                        backgroundColor: isHeroPlaying ? theme.olive : theme.primary,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    {isHeroLoading ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Volume2 size={18} color="#FFFFFF" />
                    )}
                    <Text style={styles.listenButtonText}>{audioTarget.buttonLabelNl}</Text>
                  </Pressable>
                  {hasHeroError && (
                    <Text
                      style={[styles.audioErrorBanner, { color: theme.error }]}
                      accessibilityLiveRegion="polite"
                    >
                      Audio niet beschikbaar (controleer je internetverbinding)
                    </Text>
                  )}
                </>
              ) : (
                <Text style={[styles.noAudioHeroNote, { color: theme.textMuted }]}>
                  Voor deze letter is nog geen losse audio-opname beschikbaar.
                </Text>
              )}
            </View>

            <JoiningFormsSection model={joiningModel} />

            {contrastTwin && (
              <View
                style={[
                  styles.contrastCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.contrastSerto, { color: theme.primary }]}>
                  {padSertoText(contrastTwin.twinSerto)}
                </Text>
                <View style={styles.contrastCopy}>
                  <Text style={[styles.contrastHeading, { color: theme.textMuted }]}>
                    LET OP HET VERSCHIL ({contrastTwin.twinSound})
                  </Text>
                  <Text style={[styles.contrastTip, { color: theme.textPrimary }]}>
                    {contrastTwin.tipNl}
                  </Text>
                </View>
              </View>
            )}

            <Text
              style={[styles.sectionTitle, { color: theme.textMuted }]}
              accessibilityRole="header"
            >
              UITSPRAAK EN UITLEG
            </Text>
            <View
              style={[
                styles.noteCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.noteText, { color: theme.textPrimary }]}>
                {pronunciationNote}
              </Text>
            </View>

            {letter.begadkefatExamples.length > 0 && (
              <>
                <Text
                  style={[styles.sectionTitle, { color: theme.textMuted }]}
                  accessibilityRole="header"
                >
                  HARD EN ZACHT (BEGADKEFAT)
                </Text>
                <View style={styles.exampleList}>
                  {letter.begadkefatExamples.map((ex, idx) => {
                    const key = `${letter.id}_beg_${idx}`;
                    return (
                      <ExampleRow
                        key={key}
                        itemKey={key}
                        example={ex}
                        isLoading={
                          audioState.activeItemId === key && audioState.status === "loading"
                        }
                        isPlaying={
                          audioState.activeItemId === key && audioState.status === "playing"
                        }
                        hasError={audioState.errorItemId === key && audioState.status === "error"}
                      />
                    );
                  })}
                </View>
              </>
            )}

            {letter.examples.length > 0 && (
              <>
                <Text
                  style={[styles.sectionTitle, { color: theme.textMuted }]}
                  accessibilityRole="header"
                >
                  VOORBEELDWOORDEN
                </Text>
                <View style={styles.exampleList}>
                  {letter.examples.map((ex, idx) => {
                    const key = `${letter.id}_ex_${idx}`;
                    return (
                      <ExampleRow
                        key={key}
                        itemKey={key}
                        example={ex}
                        isLoading={
                          audioState.activeItemId === key && audioState.status === "loading"
                        }
                        isPlaying={
                          audioState.activeItemId === key && audioState.status === "playing"
                        }
                        hasError={audioState.errorItemId === key && audioState.status === "error"}
                      />
                    );
                  })}
                </View>
              </>
            )}
          </ScrollView>
        </View>
      </View>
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
    maxHeight: "90%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingTop: 16,
    paddingHorizontal: 18,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 10,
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
    lineHeight: 19,
    marginTop: 2,
  },
  familyRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 10,
  },
  familyChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  familySerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 22,
    lineHeight: 34,
    paddingHorizontal: 4,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  familyLabel: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
  },
  scrollBody: {
    paddingTop: 2,
  },
  heroCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: "center",
    marginBottom: 12,
  },
  heroGlyph: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 50,
    lineHeight: 74,
    paddingHorizontal: 12,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginTop: 2,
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
  badgeExplain: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    lineHeight: 17,
    textAlign: "center",
    marginTop: 6,
    paddingHorizontal: 6,
  },
  listenButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  listenButtonText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 14,
    color: "#FFFFFF",
  },
  audioErrorBanner: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    textAlign: "center",
    marginTop: 6,
  },
  noAudioHeroNote: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    textAlign: "center",
    marginTop: 10,
  },
  contrastCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 10,
  },
  contrastSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 28,
    lineHeight: 42,
    paddingHorizontal: 6,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  contrastCopy: {
    flex: 1,
  },
  contrastHeading: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  contrastTip: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  sectionTitle: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
    letterSpacing: 0.8,
    marginBottom: 8,
    marginTop: 8,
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
  audioErrorInline: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 11,
    marginTop: 3,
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
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  noAudioTag: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 11,
  },
});
