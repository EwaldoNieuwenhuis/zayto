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
  stepIndex: number;
  totalSteps: number;
}

/**
 * Teach-first flashcard presenting a single Serto letter, Begadkefat variant, or Zow'o vowel
 * with joining forms, verified audio playback, and a concise Dutch pronunciation note.
 */
export const ScriptIntroCardView: React.FC<ScriptIntroCardViewProps> = ({
  card,
  stepIndex,
  totalSteps,
}) => {
  const theme = useSuryoyeTheme();
  const isRightOnly = card.joiningType === "right_only";

  const playMainAudio = () => {
    if (!card.audioUrl && !card.audioAltUrl) return;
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

  return (
    <View
      style={[styles.card, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}
    >
      <View style={styles.topMetaRow}>
        <View style={[styles.badge, { backgroundColor: theme.primarySoft }]}>
          <Text style={[styles.badgeText, { color: theme.primary }]}>{card.badgeNl}</Text>
        </View>
        <Text style={[styles.stepCounter, { color: theme.textMuted }]}>
          {stepIndex + 1} / {totalSteps}
        </Text>
      </View>

      <Text style={[styles.sertoHero, { color: theme.textPrimary }]}>
        {padSertoText(card.sertoMain)}
      </Text>

      <Text style={[styles.title, { color: theme.textPrimary }]}>{card.titleNl}</Text>
      <Text style={[styles.soundLabel, { color: theme.primary }]}>{card.soundLabel}</Text>

      {Boolean(card.audioUrl || card.audioAltUrl) && (
        <Pressable
          onPress={playMainAudio}
          style={({ pressed }) => [
            styles.audioBtn,
            { backgroundColor: theme.primarySoft, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Volume2 size={17} color={theme.primary} />
          <Text style={[styles.audioBtnText, { color: theme.primary }]}>
            {card.audioLabelNl ?? "Beluister uitspraak"}
          </Text>
        </Pressable>
      )}

      {card.forms && (
        <View style={styles.formsSection}>
          <Text style={[styles.sectionKicker, { color: theme.textMuted }]}>VERBINDINGSVORMEN</Text>
          <View style={styles.formsGrid}>
            {[
              { label: "Los", value: card.forms.isolated },
              { label: "Begin", value: card.forms.initial },
              { label: "Midden", value: card.forms.medial },
              { label: "Eind", value: card.forms.final },
            ].map((item) => (
              <View
                key={item.label}
                style={[
                  styles.formCell,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.formSerto, { color: theme.textPrimary }]}>
                  {padSertoText(item.value)}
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

      {card.exampleWord && (
        <Pressable
          onPress={playExampleAudio}
          disabled={!card.exampleWord.audioUrl && !card.exampleWord.audioAltUrl}
          style={({ pressed }) => [
            styles.exampleBox,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              opacity: pressed ? 0.84 : 1,
            },
          ]}
        >
          <View style={styles.exampleTextWrap}>
            <Text style={[styles.exampleKicker, { color: theme.textMuted }]}>VOORBEELDWOORD</Text>
            <View style={styles.exampleWordRow}>
              {Boolean(card.exampleWord.serto) && (
                <Text style={[styles.exampleSerto, { color: theme.textPrimary }]}>
                  {padSertoText(card.exampleWord.serto)}
                </Text>
              )}
              <Text style={[styles.exampleLatin, { color: theme.textPrimary }]}>
                {card.exampleWord.latin}
              </Text>
            </View>
            {Boolean(card.exampleWord.translationNl) && (
              <Text style={[styles.exampleNl, { color: theme.textSecondary }]}>
                {card.exampleWord.translationNl}
              </Text>
            )}
          </View>
          {Boolean(card.exampleWord.audioUrl || card.exampleWord.audioAltUrl) && (
            <View style={[styles.exampleAudioIcon, { backgroundColor: theme.oliveSoft }]}>
              <Volume2 size={16} color={theme.olive} />
            </View>
          )}
        </Pressable>
      )}

      <Text style={[styles.noteText, { color: theme.textSecondary }]}>{card.noteNl}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    alignItems: "center",
  },
  topMetaRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  badge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
  },
  stepCounter: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
  },
  sertoHero: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 64,
    lineHeight: 96,
    paddingHorizontal: 14,
    includeFontPadding: true,
    writingDirection: "rtl",
    textAlign: "center",
  },
  title: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 21,
    textAlign: "center",
  },
  soundLabel: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 15,
    marginTop: 3,
    textAlign: "center",
  },
  audioBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 9,
    marginTop: 12,
  },
  audioBtnText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
  },
  formsSection: {
    width: "100%",
    marginTop: 16,
  },
  sectionKicker: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 10,
    letterSpacing: 1,
    marginBottom: 8,
    textAlign: "center",
  },
  formsGrid: {
    flexDirection: "row",
    gap: 8,
  },
  formCell: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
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
  formLabel: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 10,
    marginTop: 2,
  },
  joiningRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 10,
  },
  joinDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  joiningText: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    textAlign: "center",
  },
  exampleBox: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 14,
    gap: 10,
  },
  exampleTextWrap: { flex: 1 },
  exampleKicker: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 10,
    letterSpacing: 0.8,
  },
  exampleWordRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 2,
  },
  exampleSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 22,
    lineHeight: 34,
    paddingHorizontal: 4,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  exampleLatin: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 14,
  },
  exampleNl: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    marginTop: 2,
  },
  exampleAudioIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  noteText: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 14,
  },
});
