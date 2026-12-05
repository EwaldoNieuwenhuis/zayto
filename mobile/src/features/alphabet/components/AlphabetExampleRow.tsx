import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Volume2 } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { AlphabetExampleItem } from "../../../core/db/repositories";
import { suraytAudio } from "../../../engine/audio";
import { useSuryoyeTheme } from "../../../theme/colors";
import { padSertoText, SURAYT_FONTS } from "../../../theme/typography";

interface AlphabetExampleRowProps {
  example: AlphabetExampleItem;
  itemKey: string;
  isLoading: boolean;
  isPlaying: boolean;
  hasError: boolean;
  showNoAudioTag?: boolean;
}

/**
 * Shared example-word row with toggleable audio playback, loading/playing/error states,
 * and Android-safe Serto typography for LetterDetailModal and VowelTabView.
 */
export const AlphabetExampleRow: React.FC<AlphabetExampleRowProps> = ({
  example,
  itemKey,
  isLoading,
  isPlaying,
  hasError,
  showNoAudioTag = true,
}) => {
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
      accessibilityState={hasAudio ? { busy: isLoading } : undefined}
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
        ) : showNoAudioTag ? (
          <Text style={[styles.noAudioTag, { color: theme.textMuted }]}>Geen opname</Text>
        ) : null}
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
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
