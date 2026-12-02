import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Volume2 } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { suraytAudio } from "../../../engine/audio";
import { useSuryoyeTheme } from "../../../theme/colors";
import { padSertoText, SURAYT_FONTS } from "../../../theme/typography";
import { ScriptIntroCard } from "../engine/scriptCurriculum";

interface ScriptIntroCardViewProps {
  card: ScriptIntroCard;
}

/**
 * Renders a Serto word with an optional target letter highlighted in primary crimson,
 * keeping every nested segment explicitly in NotoSansSyriacWestern-Regular (AGENTS.md).
 */
function HighlightedSertoWord({
  word,
  highlight,
  baseColor,
  highlightColor,
}: {
  word: string;
  highlight: string | null;
  baseColor: string;
  highlightColor: string;
}) {
  const padded = padSertoText(word);
  if (!highlight) {
    return <Text style={[styles.exampleSerto, { color: baseColor }]}>{padded}</Text>;
  }
  const idx = padded.indexOf(highlight);
  if (idx < 0) {
    return <Text style={[styles.exampleSerto, { color: baseColor }]}>{padded}</Text>;
  }
  const before = padded.slice(0, idx);
  const match = padded.slice(idx, idx + highlight.length);
  const after = padded.slice(idx + highlight.length);
  return (
    <Text style={[styles.exampleSerto, { color: baseColor }]}>
      {before}
      <Text style={[styles.exampleSertoMatch, { color: highlightColor }]}>{match}</Text>
      {after}
    </Text>
  );
}

/**
 * Calm, single-anchor introduction view for one Serto letter, variant, or Zow'o vowel.
 * - Lessons 1-3: hero tappable audio tile + primary sound + acrophonic name + optional twin/phonetic cue.
 * - Lesson 4: adds an RTL-ordered joining strip (Einde <- Midden <- Begin) and vertical example word.
 */
export const ScriptIntroCardView: React.FC<ScriptIntroCardViewProps> = ({ card }) => {
  const theme = useSuryoyeTheme();
  const hasMainAudio = Boolean(card.audioUrl || card.audioAltUrl);
  const isRightOnly = card.joiningType === "right_only";

  const playMainAudio = () => {
    if (!hasMainAudio) return;
    Haptics.selectionAsync();
    suraytAudio.playPronunciation(card.id, card.audioUrl, 1.0, card.audioAltUrl);
  };

  const playExampleAudio = () => {
    if (!card.exampleWord?.audioUrl && !card.exampleWord?.audioAltUrl) return;
    Haptics.selectionAsync();
    suraytAudio.playPronunciation(
      `${card.id}_ex`,
      card.exampleWord.audioUrl,
      1.0,
      card.exampleWord.audioAltUrl
    );
  };

  const hasExampleAudio = Boolean(card.exampleWord?.audioUrl || card.exampleWord?.audioAltUrl);

  return (
    <View style={styles.container}>
      {/* Hero Serto tile doubles as the single direct audio control (Spatial Contiguity) */}
      <Pressable
        onPress={playMainAudio}
        disabled={!hasMainAudio}
        accessibilityRole={hasMainAudio ? "button" : "text"}
        accessibilityLabel={hasMainAudio ? `Beluister ${card.titleNl}` : `Letter ${card.titleNl}`}
        style={({ pressed }) => [
          styles.heroTile,
          {
            backgroundColor: theme.surfaceElevated,
            borderColor: pressed && hasMainAudio ? theme.primary : theme.border,
            transform: [{ scale: pressed && hasMainAudio ? 0.97 : 1 }],
          },
        ]}
      >
        <Text style={[styles.sertoHero, { color: theme.textPrimary }]}>
          {padSertoText(card.sertoMain)}
        </Text>
        {hasMainAudio && (
          <View style={[styles.tileAudioBadge, { backgroundColor: theme.primarySoft }]}>
            <Volume2 size={15} color={theme.primary} />
          </View>
        )}
      </Pressable>

      {/* Primary sound + acrophonic letter name */}
      <Text style={[styles.soundHero, { color: theme.primary }]}>{card.soundDisplay}</Text>

      <Text style={[styles.nameRow, { color: theme.textSecondary }]}>
        {card.acrophonicParts ? (
          <>
            <Text style={[styles.nameAcrophonic, { color: theme.primary }]}>
              {card.acrophonicParts.highlight}
            </Text>
            {card.acrophonicParts.rest}
          </>
        ) : (
          card.titleNl
        )}
      </Text>

      {/* Selective Dutch articulation cue ONLY when the sound differs from standard Dutch */}
      {card.phoneticMirrorNl && (
        <Text style={[styles.mirrorText, { color: theme.textSecondary }]}>
          {card.phoneticMirrorNl}
        </Text>
      )}

      {/* Targeted visual contrast cue ONLY for look-alike twin pairs */}
      {card.contrastHint && (
        <View
          style={[
            styles.contrastPill,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.contrastTwinSerto, { color: theme.textPrimary }]}>
            {padSertoText(card.contrastHint.twinSerto)}
          </Text>
          <Text style={[styles.contrastText, { color: theme.textSecondary }]}>
            {card.contrastHint.tipNl}
          </Text>
        </View>
      )}

      {/* Lesson 4 ONLY: RTL-ordered joining strip (Einde <- Midden <- Begin) */}
      {card.forms && (
        <View style={styles.formsSection}>
          <Text style={[styles.rtlHint, { color: theme.textMuted }]}>
            ← SCHRIJFRICHTING (RECHTS NAAR LINKS)
          </Text>
          <View style={styles.formsGrid}>
            {[
              { label: "Einde", value: card.forms.final },
              { label: "Midden", value: isRightOnly ? "—" : card.forms.medial || "—" },
              { label: "Begin", value: card.forms.initial },
            ].map((item) => (
              <View
                key={item.label}
                style={[
                  styles.formCell,
                  { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                ]}
              >
                <Text
                  style={[
                    item.value === "—" ? styles.formDash : styles.formSerto,
                    { color: theme.textPrimary },
                  ]}
                >
                  {item.value === "—" ? "—" : padSertoText(item.value)}
                </Text>
                <Text style={[styles.formLabel, { color: theme.textMuted }]}>{item.label}</Text>
              </View>
            ))}
          </View>
          {card.joiningRuleNl && (
            <View style={styles.joiningRow}>
              <View
                style={[
                  styles.joinDot,
                  { backgroundColor: isRightOnly ? theme.terracotta : theme.olive },
                ]}
              />
              <Text style={[styles.joiningText, { color: theme.textSecondary }]}>
                {card.joiningRuleNl}
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Lesson 4 & 5 ONLY: vertically stacked example word (never side-by-side RTL/LTR) */}
      {card.exampleWord && (
        <Pressable
          onPress={playExampleAudio}
          disabled={!hasExampleAudio}
          style={({ pressed }) => [
            styles.exampleBox,
            {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.border,
              opacity: pressed && hasExampleAudio ? 0.84 : 1,
            },
          ]}
        >
          <View style={styles.exampleCenter}>
            {Boolean(card.exampleWord.serto) && (
              <HighlightedSertoWord
                word={card.exampleWord.serto}
                highlight={card.exampleWord.highlightSerto}
                baseColor={theme.textPrimary}
                highlightColor={theme.primary}
              />
            )}
            <Text style={[styles.exampleLatin, { color: theme.textSecondary }]}>
              {card.exampleWord.latin}
              {card.exampleWord.translationNl ? ` (${card.exampleWord.translationNl})` : ""}
            </Text>
          </View>
          {hasExampleAudio && (
            <View style={[styles.exampleAudioIcon, { backgroundColor: theme.oliveSoft }]}>
              <Volume2 size={15} color={theme.olive} />
            </View>
          )}
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: "100%",
    alignItems: "center",
    paddingHorizontal: 8,
  },
  heroTile: {
    width: 140,
    height: 140,
    borderRadius: 28,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  sertoHero: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 68,
    lineHeight: 96,
    paddingHorizontal: 14,
    includeFontPadding: true,
    writingDirection: "rtl",
    textAlign: "center",
  },
  tileAudioBadge: {
    position: "absolute",
    right: 10,
    bottom: 10,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  soundHero: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 32,
    marginTop: 18,
    textAlign: "center",
  },
  nameRow: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 16,
    marginTop: 4,
    textAlign: "center",
  },
  nameAcrophonic: {
    fontFamily: SURAYT_FONTS.latinBold,
  },
  mirrorText: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 10,
    maxWidth: 300,
  },
  contrastPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginTop: 14,
  },
  contrastTwinSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 22,
    lineHeight: 32,
    paddingHorizontal: 4,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  contrastText: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    flexShrink: 1,
  },
  formsSection: {
    width: "100%",
    marginTop: 16,
  },
  rtlHint: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 10,
    letterSpacing: 0.8,
    textAlign: "center",
    marginBottom: 8,
  },
  formsGrid: {
    flexDirection: "row",
    gap: 8,
  },
  formCell: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: "center",
  },
  formSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 28,
    lineHeight: 42,
    paddingHorizontal: 6,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  formDash: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 20,
    lineHeight: 42,
  },
  formLabel: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 11,
    marginTop: 2,
  },
  joiningRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 8,
  },
  joinDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  joiningText: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
  },
  exampleBox: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 12,
    gap: 10,
  },
  exampleCenter: {
    flex: 1,
    alignItems: "center",
  },
  exampleSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 26,
    lineHeight: 40,
    paddingHorizontal: 6,
    includeFontPadding: true,
    writingDirection: "rtl",
    textAlign: "center",
  },
  exampleSertoMatch: {
    fontFamily: SURAYT_FONTS.sertoRegular,
  },
  exampleLatin: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 13,
    marginTop: 1,
    textAlign: "center",
  },
  exampleAudioIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
});
