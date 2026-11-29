import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Volume2 } from "lucide-react-native";
import { AlphabetVowelItem } from "../../../core/db/repositories";
import { suraytAudio } from "../../../engine/audio";
import { useSuryoyeTheme } from "../../../theme/colors";
import { padSertoText, SURAYT_FONTS } from "../../../theme/typography";

interface VowelTabViewProps {
  vowels: AlphabetVowelItem[];
}

function positionLabelNl(position: string, isShort: boolean): string {
  if (position === "letter") return "Klinkerletter";
  if (position === "below" || isShort) return "Onder de letter (kort)";
  if (position === "phonetic") return "Fonetische groep";
  return "Boven de letter";
}

/**
 * Displays classical Syriac Zow'e, modern Surayt vowels (above/below/vowel letters),
 * and phonetic vowel example groups with tap-to-play verified audio.
 */
export const VowelTabView: React.FC<VowelTabViewProps> = ({ vowels }) => {
  const theme = useSuryoyeTheme();

  const classical = vowels.filter((v) => v.system === "classical");
  const surayt = vowels.filter((v) => v.system === "surayt");
  const phonetic = vowels.filter((v) => v.system === "phonetic");

  const renderSymbolSection = (title: string, subtitle: string, items: AlphabetVowelItem[]) => {
    if (items.length === 0) return null;
    return (
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>{title}</Text>
        <Text style={[styles.sectionSub, { color: theme.textSecondary }]}>{subtitle}</Text>
        <View style={styles.symbolGrid}>
          {items.map((v) => (
            <View
              key={v.id}
              style={[
                styles.symbolCard,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <View style={styles.symbolTop}>
                <Text style={[styles.latinBadge, { color: theme.primary }]}>{v.latinValue}</Text>
                {Boolean(v.symbolSerto) && (
                  <Text style={[styles.sertoMark, { color: theme.textPrimary }]}>
                    {padSertoText(v.symbolSerto)}
                  </Text>
                )}
              </View>
              <Text style={[styles.vowelName, { color: theme.textPrimary }]}>{v.nameLat}</Text>
              <Text style={[styles.posTag, { color: theme.textMuted }]}>
                {positionLabelNl(v.position, v.isShort)}
              </Text>
            </View>
          ))}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {renderSymbolSection(
        "KLASSIEKE KLINKERS (ZOW'E)",
        "De vijf traditionele West-Syrische klinkertekens.",
        classical
      )}
      {renderSymbolSection(
        "SURAYT KLINKERSYSTEEM",
        "Boven de medeklinker voor normale klinkers, onder de medeklinker voor korte klinkers.",
        surayt
      )}

      {phonetic.length > 0 && (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
            FONETISCHE KLINKERGROEPEN MET AUDIO
          </Text>
          <Text style={[styles.sectionSub, { color: theme.textSecondary }]}>
            Tik op een voorbeeldwoord om de Surayt-uitspraak te horen.
          </Text>

          <View style={styles.phoneticList}>
            {phonetic.map((group) => (
              <View
                key={group.id}
                style={[
                  styles.phoneticCard,
                  { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                ]}
              >
                <View style={styles.phoneticHeader}>
                  <Text style={[styles.phoneticTitle, { color: theme.primary }]}>
                    {group.latinValue || group.nameLat}
                  </Text>
                  {Boolean(group.explanationNl) && (
                    <Text
                      style={[styles.phoneticNote, { color: theme.textSecondary }]}
                      numberOfLines={2}
                    >
                      {group.explanationNl}
                    </Text>
                  )}
                </View>

                <View style={styles.examplesWrap}>
                  {group.examples.map((ex, idx) => {
                    const hasAudio = Boolean(ex.audioUrl || ex.audioAltUrl);
                    return (
                      <Pressable
                        key={`${group.id}_ex_${idx}`}
                        onPress={() => {
                          if (hasAudio) {
                            suraytAudio.playPronunciation(
                              `${group.id}_ex_${idx}`,
                              ex.audioUrl,
                              1.0,
                              ex.audioAltUrl
                            );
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
                        <View style={styles.exampleMeta}>
                          <Text style={[styles.exampleLat, { color: theme.textPrimary }]}>
                            {ex.suraytLat}
                          </Text>
                          {Boolean(ex.translationNl) && (
                            <Text style={[styles.exampleNl, { color: theme.textSecondary }]}>
                              {ex.translationNl}
                            </Text>
                          )}
                        </View>
                        <View style={styles.exampleRight}>
                          <Text style={[styles.exampleSerto, { color: theme.textPrimary }]}>
                            {padSertoText(ex.suraytSerto)}
                          </Text>
                          {hasAudio && (
                            <View
                              style={[styles.audioIcon, { backgroundColor: theme.primarySoft }]}
                            >
                              <Volume2 size={14} color={theme.primary} />
                            </View>
                          )}
                        </View>
                      </Pressable>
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
    gap: 8,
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
    width: "48%",
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
  symbolTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 40,
  },
  latinBadge: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 20,
  },
  sertoMark: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 30,
    lineHeight: 44,
    paddingHorizontal: 6,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  vowelName: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
    marginTop: 4,
  },
  posTag: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 11,
    marginTop: 2,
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
  exampleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  exampleMeta: {
    flex: 1,
    paddingRight: 8,
  },
  exampleLat: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 14,
  },
  exampleNl: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    marginTop: 1,
  },
  exampleRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  exampleSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 21,
    lineHeight: 34,
    paddingHorizontal: 6,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  audioIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
});
