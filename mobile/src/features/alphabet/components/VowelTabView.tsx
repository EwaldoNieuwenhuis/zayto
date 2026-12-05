import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronDown, ChevronUp, Volume2 } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { AlphabetVowelItem } from "../../../core/db/repositories";
import { suraytAudio } from "../../../engine/audio";
import { useAudioPlaybackState } from "../../../engine/useAudioPlaybackState";
import { useSuryoyeTheme } from "../../../theme/colors";
import { padSertoText, SURAYT_FONTS } from "../../../theme/typography";
import { buildVowelHubModel } from "../model/vowelHubModel";
import { AlphabetExampleRow } from "./AlphabetExampleRow";

interface VowelTabViewProps {
  vowels: AlphabetVowelItem[];
}

/**
 * Displays the unified 7-vowel Surayt system grouped by reading function
 * (above letter, below letter, vowel letters) on visible Bet carriers with direct audio,
 * a collapsible Classical Zow'e comparison section, and sound-first phonetic examples.
 */
export const VowelTabView: React.FC<VowelTabViewProps> = ({ vowels }) => {
  const theme = useSuryoyeTheme();
  const audioState = useAudioPlaybackState();
  const [showClassical, setShowClassical] = useState(false);

  const model = useMemo(() => buildVowelHubModel(vowels), [vowels]);

  useEffect(() => {
    return () => {
      suraytAudio.stop();
    };
  }, []);

  return (
    <View style={styles.container}>
      {model.suraytGroups.map((group) => (
        <View key={group.key} style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>{group.titleNl}</Text>
          <Text style={[styles.sectionSub, { color: theme.textSecondary }]}>
            {group.subtitleNl}
          </Text>

          <View style={styles.symbolGrid}>
            {group.items.map((item) => {
              const itemKey = `${item.id}_sample`;
              const hasAudio = Boolean(
                item.audioExample?.audioUrl || item.audioExample?.audioAltUrl
              );
              const isLoading =
                hasAudio && audioState.activeItemId === itemKey && audioState.status === "loading";
              const isPlaying =
                hasAudio && audioState.activeItemId === itemKey && audioState.status === "playing";
              const hasError =
                hasAudio && audioState.errorItemId === itemKey && audioState.status === "error";

              return (
                <Pressable
                  key={item.id}
                  disabled={!hasAudio}
                  onPress={() => {
                    if (!item.audioExample) return;
                    Haptics.selectionAsync();
                    suraytAudio.togglePronunciation(
                      itemKey,
                      item.audioExample.audioUrl,
                      1.0,
                      item.audioExample.audioAltUrl
                    );
                  }}
                  accessibilityRole={hasAudio ? "button" : "text"}
                  accessibilityLabel={
                    hasAudio
                      ? `Beluister klinker ${item.plainSoundNl}, ${item.nameLat}`
                      : `${item.plainSoundNl}, ${item.nameLat}`
                  }
                  accessibilityState={hasAudio ? { busy: isLoading } : undefined}
                  style={({ pressed }) => [
                    styles.symbolCard,
                    {
                      backgroundColor: theme.surfaceElevated,
                      borderColor: isPlaying ? theme.primary : theme.border,
                      opacity: pressed && hasAudio ? 0.82 : 1,
                    },
                  ]}
                >
                  <View style={styles.cardHeader}>
                    <View
                      style={[
                        styles.glyphContainer,
                        { backgroundColor: theme.surface, borderColor: theme.border },
                      ]}
                    >
                      <Text style={[styles.sertoCarrier, { color: theme.textPrimary }]}>
                        {padSertoText(item.displayCarrierSerto)}
                      </Text>
                    </View>

                    {hasAudio && (
                      <View
                        style={[
                          styles.audioIcon,
                          { backgroundColor: isPlaying ? theme.primary : theme.primarySoft },
                        ]}
                      >
                        {isLoading ? (
                          <ActivityIndicator size="small" color={theme.primary} />
                        ) : (
                          <Volume2 size={14} color={isPlaying ? "#FFFFFF" : theme.primary} />
                        )}
                      </View>
                    )}
                  </View>

                  <Text style={[styles.soundLabel, { color: theme.primary }]} numberOfLines={2}>
                    {item.plainSoundNl}
                  </Text>
                  <Text style={[styles.vowelName, { color: theme.textSecondary }]}>
                    {item.nameLat}
                  </Text>
                  {item.audioExample && (
                    <Text style={[styles.sampleHint, { color: theme.textMuted }]} numberOfLines={1}>
                      Bijv. {item.audioExample.suraytLat} ({item.audioExample.translationNl})
                    </Text>
                  )}
                  {hasError && (
                    <Text
                      style={[styles.audioErrorInline, { color: theme.error }]}
                      accessibilityLiveRegion="polite"
                    >
                      Audio niet beschikbaar
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}

      {model.classicalVowels.length > 0 && (
        <View
          style={[
            styles.accordionCard,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
          ]}
        >
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              setShowClassical((prev) => !prev);
            }}
            accessibilityRole="button"
            accessibilityState={{ expanded: showClassical }}
            style={styles.accordionHeader}
          >
            <View style={styles.accordionTitleWrap}>
              <Text style={[styles.accordionTitle, { color: theme.textPrimary }]}>
                Achtergrond: Klassieke Zow&apos;e ({model.classicalVowels.length})
              </Text>
              <Text style={[styles.accordionSub, { color: theme.textSecondary }]}>
                In klassiek Syrisch zijn i en oe tekens boven de letter in plaats van losse letters.
              </Text>
            </View>
            {showClassical ? (
              <ChevronUp size={18} color={theme.textSecondary} />
            ) : (
              <ChevronDown size={18} color={theme.textSecondary} />
            )}
          </Pressable>

          {showClassical && (
            <View style={styles.classicalRow}>
              {model.classicalVowels.map((v) => (
                <View
                  key={v.id}
                  style={[
                    styles.classicalTile,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.classicalSerto, { color: theme.textPrimary }]}>
                    {padSertoText(v.displayCarrierSerto)}
                  </Text>
                  <Text style={[styles.classicalLatin, { color: theme.primary }]}>
                    {v.latinValue}
                  </Text>
                  <Text
                    style={[styles.classicalName, { color: theme.textMuted }]}
                    numberOfLines={1}
                  >
                    {v.nameLat}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      {model.phoneticGroups.length > 0 && (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
            VOORBEELDWOORDEN PER KLINKERKLANK
          </Text>
          <Text style={[styles.sectionSub, { color: theme.textSecondary }]}>
            Tik op een woord om de Surayt-uitspraak te horen.
          </Text>

          <View style={styles.phoneticList}>
            {model.phoneticGroups.map((group) => (
              <View
                key={group.id}
                style={[
                  styles.phoneticCard,
                  { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                ]}
              >
                <View style={styles.phoneticHeader}>
                  <Text style={[styles.phoneticTitle, { color: theme.primary }]}>
                    {group.titleNl}
                  </Text>
                  {Boolean(group.subtitleNl) && (
                    <Text style={[styles.phoneticNote, { color: theme.textSecondary }]}>
                      {group.subtitleNl}
                    </Text>
                  )}
                </View>

                <View style={styles.examplesWrap}>
                  {group.examples.map((ex, idx) => {
                    const key = `${group.id}_ex_${idx}`;
                    return (
                      <AlphabetExampleRow
                        key={key}
                        itemKey={key}
                        example={ex}
                        showNoAudioTag={false}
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
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 18,
  },
  section: {
    gap: 6,
  },
  sectionTitle: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
    letterSpacing: 0.8,
  },
  sectionSub: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 4,
  },
  symbolGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  symbolCard: {
    width: "48.2%",
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  glyphContainer: {
    width: 56,
    height: 56,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  sertoCarrier: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 32,
    lineHeight: 48,
    paddingHorizontal: 6,
    includeFontPadding: true,
    writingDirection: "rtl",
    textAlign: "center",
  },
  soundLabel: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 14,
    lineHeight: 20,
  },
  vowelName: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    marginTop: 2,
  },
  sampleHint: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 11,
    marginTop: 4,
  },
  audioErrorInline: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 11,
    marginTop: 4,
  },
  accordionCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  accordionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  accordionTitleWrap: {
    flex: 1,
    gap: 2,
  },
  accordionTitle: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 14,
  },
  accordionSub: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    lineHeight: 17,
  },
  classicalRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  classicalTile: {
    width: "18%",
    minWidth: 56,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    alignItems: "center",
  },
  classicalSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 26,
    lineHeight: 40,
    paddingHorizontal: 4,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  classicalLatin: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
  },
  classicalName: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 10,
    marginTop: 1,
  },
  phoneticList: {
    gap: 12,
  },
  phoneticCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  phoneticHeader: {
    gap: 2,
  },
  phoneticTitle: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 15,
  },
  phoneticNote: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    lineHeight: 17,
  },
  examplesWrap: {
    gap: 8,
  },
  audioIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
});
