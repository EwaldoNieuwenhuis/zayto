import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSuryoyeTheme } from "../../../theme/colors";
import { padSertoText, SURAYT_FONTS } from "../../../theme/typography";
import { LetterJoiningModel } from "../model/alphabetHubModel";

interface JoiningFormsSectionProps {
  model: LetterJoiningModel;
  compact?: boolean;
}

/**
 * Pedagogical RTL joining-form viewer shared by LetterDetailModal and ScriptIntroCardView.
 * - Explains what joining forms are in plain Dutch right under the heading.
 * - Displays cards in natural Dutch learning order (1 -> 2 or 1 -> 2 -> 3 -> 4) in a
 *   spacious 2-column grid so labels never truncate on small screens.
 * - Renders every Serto context word as ONE unbroken <Text> run so Android HarfBuzz
 *   never breaks cursive Syriac joining across nested spans.
 */
export const JoiningFormsSection: React.FC<JoiningFormsSectionProps> = ({
  model,
  compact = false,
}) => {
  const theme = useSuryoyeTheme();

  return (
    <View style={styles.wrapper}>
      <View style={styles.headerRow}>
        <Text
          style={[styles.sectionTitle, { color: theme.textMuted }]}
          accessibilityRole="header"
        >
          VERBINDINGSVORMEN
        </Text>
        <Text
          style={[styles.rtlPill, { color: theme.primary, backgroundColor: theme.primarySoft }]}
        >
          ← Schrijfrichting
        </Text>
      </View>

      {!compact && (
        <Text style={[styles.introText, { color: theme.textSecondary }]}>
          {model.introExplanationNl}
        </Text>
      )}

      <View style={[styles.formsGrid, compact && styles.formsGridCompact]}>
        {model.cards.map((card) => {
          const showContext = card.contextSerto !== card.glyphSerto;
          return (
            <View
              key={card.key}
              accessible
              accessibilityLabel={`${card.stepNumber}. ${card.labelNl}: ${card.contextCaptionNl}`}
              style={[
                styles.formCell,
                compact && styles.formCellCompact,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={styles.cardTopMeta}>
                <View style={[styles.stepCircle, { backgroundColor: theme.primarySoft }]}>
                  <Text style={[styles.stepBadge, { color: theme.primary }]}>
                    {card.stepNumber}
                  </Text>
                </View>
                <Text style={[styles.formLabel, { color: theme.textPrimary }]} numberOfLines={1}>
                  {card.labelNl}
                </Text>
              </View>

              <View style={styles.glyphStage}>
                <Text style={[styles.formGlyph, { color: theme.primary }]}>
                  {padSertoText(card.glyphSerto)}
                </Text>
                {showContext && (
                  <Text style={[styles.contextSerto, { color: theme.textPrimary }]}>
                    {padSertoText(card.contextSerto)}
                  </Text>
                )}
              </View>

              <Text style={[styles.captionText, { color: theme.textSecondary }]}>
                {card.contextCaptionNl}
              </Text>
            </View>
          );
        })}
      </View>

      <View style={styles.ruleRow}>
        <View
          style={[
            styles.ruleDot,
            { backgroundColor: model.isRightOnly ? theme.terracotta : theme.olive },
          ]}
        />
        <Text style={[styles.ruleText, { color: theme.textSecondary }]}>
          {model.ruleSummaryNl}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    width: "100%",
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
    marginTop: 6,
  },
  sectionTitle: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
    letterSpacing: 0.8,
  },
  rtlPill: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: "hidden",
  },
  introText: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 10,
  },
  formsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  formsGridCompact: {
    gap: 6,
  },
  formCell: {
    width: "48.4%",
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
    alignItems: "center",
  },
  formCellCompact: {
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  cardTopMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    width: "100%",
    marginBottom: 4,
  },
  stepCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  stepBadge: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
  },
  formLabel: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
    flex: 1,
  },
  glyphStage: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    minHeight: 46,
    width: "100%",
  },
  formGlyph: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 30,
    lineHeight: 46,
    paddingHorizontal: 6,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  contextSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 22,
    lineHeight: 36,
    paddingHorizontal: 6,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  captionText: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 11,
    lineHeight: 15,
    textAlign: "center",
    marginTop: 4,
  },
  ruleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginTop: 8,
    paddingHorizontal: 2,
  },
  ruleDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginTop: 5,
  },
  ruleText: {
    flex: 1,
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    lineHeight: 17,
  },
});
