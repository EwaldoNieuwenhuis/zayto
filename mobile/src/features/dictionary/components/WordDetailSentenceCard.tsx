import React, { useMemo } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Square, Volume2 } from "lucide-react-native";
import type { SentenceRow, WordRow } from "../../../db/schema";
import { AudioPlaybackSnapshot, suraytAudio } from "../../../engine/audio";
import { cleanSertoDisplay } from "../../../engine/suraytLinguistics";
import type { SuryoyeTheme } from "../../../theme/colors";
import { getSertoTextStyle, padSertoText, SURAYT_FONTS } from "../../../theme/typography";
import { splitTextWithHighlight } from "../exampleSentenceMatcher";

interface WordDetailSentenceCardProps {
  sentence: SentenceRow;
  word: Pick<
    WordRow,
    "suraytLat" | "suraytLatSearch" | "suraytSerto" | "suraytSertoUnvocalized" | "pluralLat" | "pluralSerto"
  >;
  theme: SuryoyeTheme;
  audioState: AudioPlaybackSnapshot;
}

/**
 * Renders a verified example sentence with consistent RTL Serto alignment,
 * subtle word-match highlighting, and live audio loading/playing/error feedback.
 */
export const WordDetailSentenceCard: React.FC<WordDetailSentenceCardProps> = ({
  sentence,
  word,
  theme,
  audioState,
}) => {
  const detailSertoStyle = useMemo(() => getSertoTextStyle("sm", false), []);

  const cleanedSerto = useMemo(
    () => (sentence.suraytSerto ? cleanSertoDisplay(sentence.suraytSerto) : ""),
    [sentence.suraytSerto]
  );

  const sertoSegments = useMemo(() => {
    if (!cleanedSerto) return [];
    const padded = padSertoText(cleanedSerto);
    return splitTextWithHighlight(
      padded,
      word.suraytSerto || word.suraytSertoUnvocalized,
      "serto",
      word.pluralSerto
    );
  }, [cleanedSerto, word.suraytSerto, word.suraytSertoUnvocalized, word.pluralSerto]);

  const latinSegments = useMemo(
    () =>
      splitTextWithHighlight(
        sentence.suraytLat,
        word.suraytLat || word.suraytLatSearch,
        "latin",
        word.pluralLat
      ),
    [sentence.suraytLat, word.suraytLat, word.suraytLatSearch, word.pluralLat]
  );

  const hasAudio = Boolean(sentence.audioUrl || sentence.audioAltUrl);
  const isLoading = audioState.activeItemId === sentence.id && audioState.status === "loading";
  const isPlaying = audioState.activeItemId === sentence.id && audioState.status === "playing";
  const hasError = audioState.errorItemId === sentence.id && audioState.status === "error";

  const handleToggleAudio = () => {
    suraytAudio.togglePronunciation(sentence.id, sentence.audioUrl, 1.0, sentence.audioAltUrl);
  };

  return (
    <View
      style={[
        styles.sentenceCard,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      <View style={styles.sentenceTextWrap}>
        {sertoSegments.length > 0 && (
          <Text style={[detailSertoStyle, styles.sentenceSerto, { color: theme.textPrimary }]}>
            {sertoSegments.map((seg, idx) =>
              seg.highlighted ? (
                <Text
                  key={idx}
                  style={{
                    fontFamily: SURAYT_FONTS.sertoRegular,
                    color: theme.primary,
                    backgroundColor: theme.primarySoft,
                  }}
                >
                  {seg.text}
                </Text>
              ) : (
                <Text key={idx} style={{ fontFamily: SURAYT_FONTS.sertoRegular }}>
                  {seg.text}
                </Text>
              )
            )}
          </Text>
        )}

        <Text style={[styles.sentenceLat, { color: theme.textSecondary }]}>
          {latinSegments.map((seg, idx) =>
            seg.highlighted ? (
              <Text
                key={idx}
                style={[
                  styles.sentenceLatHighlight,
                  { color: theme.primary, backgroundColor: theme.primarySoft },
                ]}
              >
                {seg.text}
              </Text>
            ) : (
              <Text key={idx}>{seg.text}</Text>
            )
          )}
        </Text>

        <Text style={[styles.sentenceNl, { color: theme.textPrimary }]}>
          {sentence.translationNl}
        </Text>

        {hasError && (
          <Text style={[styles.audioErrorText, { color: theme.terracotta }]}>
            Audio niet beschikbaar
          </Text>
        )}
      </View>

      {hasAudio && (
        <Pressable
          onPress={handleToggleAudio}
          style={[
            styles.sentenceAudioBtn,
            { backgroundColor: isPlaying ? theme.primarySoft : theme.surfaceElevated },
          ]}
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? "Stop voorbeeldzin" : "Beluister voorbeeldzin"}
        >
          {isLoading ? (
            <ActivityIndicator size="small" color={theme.primary} />
          ) : isPlaying ? (
            <Square size={13} color={theme.primary} fill={theme.primary} />
          ) : (
            <Volume2 size={15} color={theme.primary} />
          )}
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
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
    gap: 3,
  },
  sentenceSerto: {
    alignSelf: "stretch",
    textAlign: "right",
  },
  sentenceLat: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    lineHeight: 18,
  },
  sentenceLatHighlight: {
    fontFamily: SURAYT_FONTS.latinBold,
  },
  sentenceNl: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
    lineHeight: 19,
  },
  audioErrorText: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 11,
    marginTop: 2,
  },
  sentenceAudioBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});
