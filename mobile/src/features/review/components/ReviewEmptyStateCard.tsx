import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import { ArrowRight, BookOpen, ChevronDown, ChevronUp, PenLine, Volume2 } from "lucide-react-native";
import { useSuryoyeTheme } from "../../../theme/colors";
import { TAB_ICONS } from "../../../theme/navigationIcons";
import { ReviewEmptyCopy } from "../reviewLobbyModel";

interface ReviewEmptyStateCardProps {
  copy: ReviewEmptyCopy;
  onGoToLearnPath: () => void;
}

const PRACTICE_PILLARS = [
  { key: "reading", label: "Lezen", Icon: BookOpen },
  { key: "listening", label: "Luisteren", Icon: Volume2 },
  { key: "production", label: "Schrijven", Icon: PenLine },
] as const;

const HOW_IT_WORKS_ITEMS = [
  {
    key: "learn",
    title: "Leerpad",
    description: "nieuwe lessen volgen en woorden vrijspelen.",
    Icon: TAB_ICONS.learn,
  },
  {
    key: "review",
    title: "Oefenen",
    description: "geleerde woorden op het juiste moment herhalen.",
    Icon: TAB_ICONS.review,
  },
  {
    key: "dictionary",
    title: "Woorden",
    description: "het woordenboek gebruiken als naslagwerk.",
    Icon: TAB_ICONS.dictionary,
  },
] as const;

/**
 * Beginner empty state for the Practice (Oefenen) tab.
 * Explains how review works, previews the three skill pillars, and directs
 * the learner to the Learning Path without cluttering the screen.
 */
export function ReviewEmptyStateCard({ copy, onGoToLearnPath }: ReviewEmptyStateCardProps) {
  const theme = useSuryoyeTheme();
  const [showHowItWorks, setShowHowItWorks] = useState(false);

  const ReviewTabIcon = TAB_ICONS.review;

  const handleToggleHowItWorks = async () => {
    await Haptics.selectionAsync();
    setShowHowItWorks((prev) => !prev);
  };

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
      ]}
    >
      <View style={[styles.iconCircle, { backgroundColor: theme.primarySoft }]}>
        <ReviewTabIcon size={30} color={theme.primary} />
      </View>

      <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>{copy.title}</Text>
      <Text style={[styles.cardBody, { color: theme.textSecondary }]}>{copy.body}</Text>

      <View style={styles.pillarRow}>
        {PRACTICE_PILLARS.map(({ key, label, Icon }) => (
          <View
            key={key}
            style={[
              styles.pillarChip,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Icon size={13} color={theme.primary} />
            <Text style={[styles.pillarLabel, { color: theme.textSecondary }]}>{label}</Text>
          </View>
        ))}
      </View>

      <Text style={[styles.unlockHint, { color: theme.textMuted }]}>{copy.unlockHint}</Text>

      <Pressable
        onPress={onGoToLearnPath}
        accessibilityRole="button"
        accessibilityLabel={copy.ctaLabel}
        style={({ pressed }) => [
          styles.primaryBtn,
          { backgroundColor: theme.primary, opacity: pressed ? 0.92 : 1 },
        ]}
      >
        <Text style={styles.primaryBtnText}>{copy.ctaLabel}</Text>
        <ArrowRight size={16} color="#FFFFFF" />
      </Pressable>

      <Pressable
        onPress={handleToggleHowItWorks}
        accessibilityRole="button"
        accessibilityState={{ expanded: showHowItWorks }}
        style={({ pressed }) => [styles.howToggleBtn, { opacity: pressed ? 0.7 : 1 }]}
      >
        <Text style={[styles.howToggleText, { color: theme.textSecondary }]}>
          Hoe werkt Oefenen?
        </Text>
        {showHowItWorks ? (
          <ChevronUp size={15} color={theme.textSecondary} />
        ) : (
          <ChevronDown size={15} color={theme.textSecondary} />
        )}
      </Pressable>

      {showHowItWorks && (
        <View
          style={[
            styles.howPanel,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          {HOW_IT_WORKS_ITEMS.map(({ key, title, description, Icon }) => (
            <View key={key} style={styles.howRow}>
              <Icon size={14} color={theme.primary} style={styles.howRowIcon} />
              <Text style={[styles.howRowText, { color: theme.textSecondary }]}>
                <Text style={[styles.howRowBold, { color: theme.textPrimary }]}>{title}: </Text>
                {description}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 22,
    paddingTop: 28,
    paddingBottom: 22,
    alignItems: "center",
    marginBottom: 14,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  cardTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 20,
    textAlign: "center",
    marginBottom: 8,
  },
  cardBody: {
    fontFamily: "NotoSans-Regular",
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginBottom: 16,
  },
  pillarRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginBottom: 16,
  },
  pillarChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  pillarLabel: {
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
  },
  unlockHint: {
    fontFamily: "NotoSans-Regular",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    marginBottom: 18,
    paddingHorizontal: 4,
  },
  primaryBtn: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 14,
  },
  primaryBtnText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 15,
    color: "#FFFFFF",
  },
  howToggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    marginTop: 14,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  howToggleText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
  },
  howPanel: {
    width: "100%",
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginTop: 8,
    gap: 8,
  },
  howRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  howRowIcon: {
    marginTop: 2,
    flexShrink: 0,
  },
  howRowText: {
    flex: 1,
    fontFamily: "NotoSans-Regular",
    fontSize: 12,
    lineHeight: 18,
  },
  howRowBold: {
    fontFamily: "NotoSans-Bold",
  },
});
