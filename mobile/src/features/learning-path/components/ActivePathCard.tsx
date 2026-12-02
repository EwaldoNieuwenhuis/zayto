import React from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { ArrowRight } from "lucide-react-native";
import { useSuryoyeTheme } from "../../../theme/colors";
import {
  padSertoText,
  SERTO_LINE_HEIGHT_SCALE,
  SURAYT_FONTS,
} from "../../../theme/typography";
import { ActivePathCardModel } from "./activePathCardModel";

interface ActivePathCardProps {
  model: ActivePathCardModel;
  onPress: () => void;
}

const SERTO_PREVIEW_FONT_SIZE = 18;
const SERTO_PREVIEW_LINE_HEIGHT = Math.round(SERTO_PREVIEW_FONT_SIZE * SERTO_LINE_HEIGHT_SCALE);

/**
 * Shared active-progress hero card for the Learning Path (chapters, chapter exams,
 * phase exams, and Part 1 script lessons).
 *
 * Uses a kicker + 2-line title hierarchy, full-width text body (no duplicate icon circle),
 * Android-safe Serto rendering, and a compact responsive footer strip.
 */
export const ActivePathCard: React.FC<ActivePathCardProps> = ({ model, onPress }) => {
  const theme = useSuryoyeTheme();
  const { width, fontScale } = useWindowDimensions();
  const isStackedFooter = width < 360 || fontScale >= 1.15;

  const isDarkInk = model.tone === "saffron";
  const backgroundColor =
    model.tone === "terracotta"
      ? theme.terracotta
      : model.tone === "saffron"
        ? theme.saffron
        : theme.primary;

  const titleColor = isDarkInk ? "#231F1C" : "#FFFFFF";
  const kickerColor = isDarkInk ? "rgba(35, 31, 28, 0.72)" : "rgba(255, 255, 255, 0.82)";
  const subtitleColor = isDarkInk ? "rgba(35, 31, 28, 0.82)" : "rgba(255, 255, 255, 0.88)";
  const sertoColor = isDarkInk ? "#231F1C" : "rgba(255, 255, 255, 0.96)";
  const footerBg = isDarkInk ? "rgba(35, 31, 28, 0.08)" : "rgba(0, 0, 0, 0.14)";
  const footerBorder = isDarkInk ? "rgba(35, 31, 28, 0.14)" : "rgba(255, 255, 255, 0.18)";
  const trackColor = isDarkInk ? "rgba(35, 31, 28, 0.2)" : "rgba(255, 255, 255, 0.28)";
  const fillColor = isDarkInk ? "#231F1C" : "#FFFFFF";

  const hasProgress = typeof model.progressPercent === "number" && model.progressPercent > 0;

  return (
    <View style={[styles.shell, { backgroundColor }]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${model.kickerNl}: ${model.titleNl}. ${model.ctaLabelNl}`}
        style={({ pressed }) => [
          styles.pressable,
          {
            opacity: pressed ? 0.92 : 1,
            transform: [{ scale: pressed ? 0.99 : 1 }],
          },
        ]}
      >
        <View style={styles.body}>
          <Text style={[styles.kicker, { color: kickerColor }]} numberOfLines={1}>
            {model.kickerNl}
          </Text>

          <Text style={[styles.title, { color: titleColor }]} numberOfLines={2}>
            {model.titleNl}
          </Text>

          {Boolean(model.subtitleNl) && (
            <Text style={[styles.subtitle, { color: subtitleColor }]} numberOfLines={2}>
              {model.subtitleNl}
            </Text>
          )}

          {(Boolean(model.sertoText) || Boolean(model.latinSubtitleNl)) && (
            <View style={styles.sertoRow}>
              {Boolean(model.sertoText) && (
                <Text style={[styles.sertoText, { color: sertoColor }]} numberOfLines={2}>
                  {padSertoText(model.sertoText)}
                </Text>
              )}
              {Boolean(model.latinSubtitleNl) && (
                <Text style={[styles.latinSub, { color: subtitleColor }]} numberOfLines={2}>
                  {model.latinSubtitleNl}
                </Text>
              )}
            </View>
          )}

          {hasProgress && (
            <View style={[styles.progressTrack, { backgroundColor: trackColor }]}>
              <View
                style={[
                  styles.progressFill,
                  {
                    backgroundColor: fillColor,
                    width: `${Math.min(100, Math.max(0, model.progressPercent ?? 0))}%`,
                  },
                ]}
              />
            </View>
          )}
        </View>

        <View
          style={[
            styles.footer,
            isStackedFooter && styles.footerStacked,
            {
              backgroundColor: footerBg,
              borderTopColor: footerBorder,
            },
          ]}
        >
          <Text
            style={[styles.footerMeta, { color: subtitleColor }]}
            numberOfLines={isStackedFooter ? 2 : 1}
          >
            {model.footerMetaNl}
          </Text>

          <View style={styles.ctaRow}>
            <Text style={[styles.ctaLabel, { color: titleColor }]}>{model.ctaLabelNl}</Text>
            <ArrowRight size={14} color={titleColor} strokeWidth={2.5} />
          </View>
        </View>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  shell: {
    borderRadius: 18,
    marginVertical: 4,
    elevation: 3,
    overflow: "hidden",
  },
  pressable: {
    width: "100%",
  },
  body: {
    paddingTop: 12,
    paddingBottom: 11,
    paddingHorizontal: 15,
  },
  kicker: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 10.5,
    letterSpacing: 0.9,
    marginBottom: 2,
  },
  title: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 17,
    lineHeight: 22,
  },
  subtitle: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  sertoRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    marginTop: 2,
  },
  sertoText: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: SERTO_PREVIEW_FONT_SIZE,
    lineHeight: SERTO_PREVIEW_LINE_HEIGHT,
    writingDirection: "rtl",
    includeFontPadding: true,
    paddingHorizontal: 4,
  },
  latinSub: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 13,
    lineHeight: 18,
    flexShrink: 1,
  },
  progressTrack: {
    height: 4,
    borderRadius: 999,
    overflow: "hidden",
    marginTop: 8,
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 15,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerStacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    gap: 4,
  },
  footerMeta: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    lineHeight: 16,
    flexShrink: 1,
  },
  ctaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  ctaLabel: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12.5,
    lineHeight: 16,
  },
});
