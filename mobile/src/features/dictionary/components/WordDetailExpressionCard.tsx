import React, { useMemo } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import { ChevronRight, Square, Volume2 } from "lucide-react-native";
import type { DictionaryWordEntry } from "../../../core/db/repositories/WordRepository";
import type { WordRow } from "../../../db/schema";
import { AudioPlaybackSnapshot, suraytAudio } from "../../../engine/audio";
import { cleanLatinDisplay, cleanSertoDisplay } from "../../../engine/suraytLinguistics";
import type { SuryoyeTheme } from "../../../theme/colors";
import { getSertoTextStyle, padSertoText, SURAYT_FONTS } from "../../../theme/typography";
import { splitTextWithHighlight } from "../exampleSentenceMatcher";

interface WordDetailExpressionCardProps {
  expressionEntry: DictionaryWordEntry;
  targetWord: Pick<
    WordRow,
    | "suraytLat"
    | "suraytLatSearch"
    | "suraytSerto"
    | "suraytSertoUnvocalized"
    | "pluralLat"
    | "pluralSerto"
  >;
  theme: SuryoyeTheme;
  audioState: AudioPlaybackSnapshot;
  onPress: (wordId: string) => void;
}

/**
 * Clickable, audio-playable card showing a multi-word dictionary expression
 * that uses the currently viewed base word (e.g., "nqoro di adno" under "adno").
 */
export const WordDetailExpressionCard: React.FC<WordDetailExpressionCardProps> = ({
  expressionEntry,
  targetWord,
  theme,
  audioState,
  onPress,
}) => {
  const { word, learningState } = expressionEntry;
  const detailSertoStyle = useMemo(() => getSertoTextStyle("sm", false), []);

  const cleanedSerto = useMemo(
    () => (word.suraytSerto ? cleanSertoDisplay(word.suraytSerto) : ""),
    [word.suraytSerto]
  );

  const sertoSegments = useMemo(() => {
    if (!cleanedSerto) return [];
    const padded = padSertoText(cleanedSerto);
    return splitTextWithHighlight(
      padded,
      targetWord.suraytSerto || targetWord.suraytSertoUnvocalized,
      "serto",
      targetWord.pluralSerto
    );
  }, [
    cleanedSerto,
    targetWord.suraytSerto,
    targetWord.suraytSertoUnvocalized,
    targetWord.pluralSerto,
  ]);

  const latinDisplay = useMemo(() => cleanLatinDisplay(word.suraytLat), [word.suraytLat]);
  const latinSegments = useMemo(
    () =>
      splitTextWithHighlight(
        latinDisplay,
        targetWord.suraytLat || targetWord.suraytLatSearch,
        "latin",
        targetWord.pluralLat
      ),
    [latinDisplay, targetWord.suraytLat, targetWord.suraytLatSearch, targetWord.pluralLat]
  );

  const hasAudio = Boolean(word.audioUrl || word.audioAltUrl);
  const isLoading = audioState.activeItemId === word.id && audioState.status === "loading";
  const isPlaying = audioState.activeItemId === word.id && audioState.status === "playing";

  const statusDotColor =
    learningState === "mastered"
      ? theme.success
      : learningState === "learning"
        ? theme.saffron
        : null;

  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync();
        suraytAudio.stop();
        onPress(word.id);
      }}
      accessibilityRole="button"
      accessibilityLabel={`Open uitdrukking ${word.translationNl}, ${latinDisplay}`}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
          opacity: pressed ? 0.84 : 1,
        },
      ]}
    >
      <View style={styles.textWrap}>
        {sertoSegments.length > 0 && (
          <Text style={[detailSertoStyle, styles.sertoText, { color: theme.textPrimary }]}>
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

        <Text style={[styles.latinText, { color: theme.textSecondary }]}>
          {latinSegments.map((seg, idx) =>
            seg.highlighted ? (
              <Text
                key={idx}
                style={[
                  styles.latinHighlight,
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

        <View style={styles.nlRow}>
          {statusDotColor && (
            <View style={[styles.statusDot, { backgroundColor: statusDotColor }]} />
          )}
          <Text style={[styles.nlText, { color: theme.textPrimary }]} numberOfLines={2}>
            {word.translationNl}
          </Text>
        </View>
      </View>

      <View style={styles.actionsCol}>
        {hasAudio && (
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              suraytAudio.togglePronunciation(word.id, word.audioUrl, 1.0, word.audioAltUrl);
            }}
            hitSlop={6}
            style={[
              styles.audioBtn,
              { backgroundColor: isPlaying ? theme.primarySoft : theme.surfaceElevated },
            ]}
            accessibilityRole="button"
            accessibilityLabel={isPlaying ? "Stop uitdrukking" : `Beluister ${latinDisplay}`}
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
        <ChevronRight size={15} color={theme.textMuted} />
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  textWrap: {
    flex: 1,
    gap: 3,
  },
  sertoText: {
    alignSelf: "stretch",
    textAlign: "right",
  },
  latinText: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    lineHeight: 18,
  },
  latinHighlight: {
    fontFamily: SURAYT_FONTS.latinBold,
  },
  nlRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  nlText: {
    flex: 1,
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
    lineHeight: 19,
  },
  actionsCol: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  audioBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});
