import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Check, Volume2 } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { AlphabetLetterItem } from "../../../core/db/repositories";
import { suraytAudio } from "../../../engine/audio";
import { useAudioPlaybackState } from "../../../engine/useAudioPlaybackState";
import { useSuryoyeTheme } from "../../../theme/colors";
import { padSertoText, SURAYT_FONTS } from "../../../theme/typography";
import { CardAudioTarget } from "../model/alphabetHubModel";

interface LetterCardProps {
  letter: AlphabetLetterItem;
  audioTarget: CardAudioTarget | null;
  variantCount: number;
  isMastered: boolean;
  onPress: (letter: AlphabetLetterItem) => void;
}

/**
 * Clean, spacious alphabet grid tile with a fixed Serto glyph box, live audio state
 * (visually distinguishing letter-name audio from example-word audio), optional '+N'
 * variant badge, and script-lesson mastery check.
 */
export const LetterCard: React.FC<LetterCardProps> = ({
  letter,
  audioTarget,
  variantCount,
  isMastered,
  onPress,
}) => {
  const theme = useSuryoyeTheme();
  const audioState = useAudioPlaybackState();
  const isRightOnly = letter.joiningType === "right_only";

  const isLoading =
    Boolean(audioTarget) &&
    audioState.activeItemId === audioTarget?.itemKey &&
    audioState.status === "loading";
  const isPlaying =
    Boolean(audioTarget) &&
    audioState.activeItemId === audioTarget?.itemKey &&
    audioState.status === "playing";

  const handlePlayAudio = () => {
    if (!audioTarget) return;
    Haptics.selectionAsync();
    suraytAudio.togglePronunciation(
      audioTarget.itemKey,
      audioTarget.audioUrl,
      1.0,
      audioTarget.audioAltUrl
    );
  };

  const audioBtnBg = isPlaying
    ? theme.olive
    : audioTarget?.isExampleWord
      ? theme.oliveSoft
      : theme.primarySoft;
  const audioIconColor = isPlaying
    ? "#FFFFFF"
    : audioTarget?.isExampleWord
      ? theme.olive
      : theme.primary;

  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync();
        onPress(letter);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${letter.nameLat}, klank ${letter.latinChar}`}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.surfaceElevated,
          borderColor: isMastered ? theme.olive : theme.border,
          opacity: pressed ? 0.84 : 1,
        },
      ]}
    >
      <View style={styles.topRow}>
        <View style={styles.soundWrap}>
          <Text style={[styles.latinChar, { color: theme.primary }]} numberOfLines={1}>
            {letter.latinChar}
          </Text>
          {isMastered && (
            <View style={[styles.masteredDot, { backgroundColor: theme.oliveSoft }]}>
              <Check size={10} color={theme.olive} strokeWidth={3} />
            </View>
          )}
        </View>

        {audioTarget && (
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              handlePlayAudio();
            }}
            hitSlop={8}
            style={[styles.audioBtn, { backgroundColor: audioBtnBg }]}
            accessibilityRole="button"
            accessibilityLabel={audioTarget.accessibilityLabelNl}
            accessibilityState={{ busy: isLoading }}
          >
            {isLoading ? (
              <ActivityIndicator size="small" color={audioIconColor} />
            ) : (
              <Volume2 size={13} color={audioIconColor} />
            )}
          </Pressable>
        )}
      </View>

      <View style={styles.glyphBox}>
        <Text style={[styles.sertoGlyph, { color: theme.textPrimary }]}>
          {padSertoText(letter.sertoIsolated)}
        </Text>
      </View>

      <Text style={[styles.nameText, { color: theme.textSecondary }]} numberOfLines={1}>
        {letter.nameLat}
      </Text>

      <View style={styles.footerRow}>
        {variantCount > 0 && (
          <View style={[styles.variantPill, { backgroundColor: theme.surface }]}>
            <Text style={[styles.variantPillText, { color: theme.textSecondary }]}>
              +{variantCount}
            </Text>
          </View>
        )}
        {isRightOnly && (
          <View style={[styles.rightOnlyPill, { backgroundColor: theme.terracottaSoft }]}>
            <Text style={[styles.rightOnlyText, { color: theme.terracotta }]}>Rechts</Text>
          </View>
        )}
        {variantCount === 0 && !isRightOnly && <View style={styles.footerSpacer} />}
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    width: "31.2%",
    borderRadius: 16,
    borderWidth: 1,
    paddingTop: 8,
    paddingBottom: 9,
    paddingHorizontal: 8,
    alignItems: "center",
  },
  topRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 26,
  },
  soundWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    flexShrink: 1,
  },
  latinChar: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 14,
  },
  masteredDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  audioBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  glyphBox: {
    minHeight: 56,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  sertoGlyph: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 36,
    lineHeight: 54,
    paddingHorizontal: 8,
    includeFontPadding: true,
    writingDirection: "rtl",
    textAlign: "center",
  },
  nameText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
    textAlign: "center",
    width: "100%",
  },
  footerRow: {
    marginTop: 5,
    minHeight: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  variantPill: {
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  variantPillText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 10,
  },
  rightOnlyPill: {
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  rightOnlyText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 10,
  },
  footerSpacer: {
    height: 16,
  },
});
