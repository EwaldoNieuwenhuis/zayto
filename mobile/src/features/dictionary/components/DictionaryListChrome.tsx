import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import {
  BookText,
  ChevronDown,
  Languages,
  RotateCcw,
  ScrollText,
} from "lucide-react-native";
import type { SuryoyeTheme } from "../../../theme/colors";
import { SURAYT_FONTS } from "../../../theme/typography";
import { DICT_LAYOUT_HEIGHTS } from "../dictionaryFormatters";

interface DictionaryQuickLinksBarProps {
  theme: SuryoyeTheme;
  onNavigate: (path: string) => void;
}

export const DictionaryQuickLinksBar: React.FC<DictionaryQuickLinksBarProps> = ({
  theme,
  onNavigate,
}) => (
  <View style={[styles.quickLinksRow, { borderBottomColor: theme.border }]}>
    <Pressable
      onPress={() => {
        Haptics.selectionAsync();
        onNavigate("/alphabet");
      }}
      accessibilityRole="button"
      accessibilityLabel="Open Alfabet"
      style={({ pressed }) => [
        styles.quickLink,
        { backgroundColor: theme.surface, opacity: pressed ? 0.75 : 1 },
      ]}
    >
      <Languages size={14} color={theme.primary} />
      <Text style={[styles.quickLinkText, { color: theme.textPrimary }]}>Alfabet</Text>
    </Pressable>

    <Pressable
      onPress={() => {
        Haptics.selectionAsync();
        onNavigate("/reading");
      }}
      accessibilityRole="button"
      accessibilityLabel="Open Verhalen"
      style={({ pressed }) => [
        styles.quickLink,
        { backgroundColor: theme.surface, opacity: pressed ? 0.75 : 1 },
      ]}
    >
      <ScrollText size={14} color={theme.primary} />
      <Text style={[styles.quickLinkText, { color: theme.textPrimary }]}>Verhalen</Text>
    </Pressable>

    <Pressable
      onPress={() => {
        Haptics.selectionAsync();
        onNavigate("/reading?tab=surcofo");
      }}
      accessibilityRole="button"
      accessibilityLabel="Open Surcofo"
      style={({ pressed }) => [
        styles.quickLink,
        { backgroundColor: theme.surface, opacity: pressed ? 0.75 : 1 },
      ]}
    >
      <BookText size={14} color={theme.primary} />
      <Text style={[styles.quickLinkText, { color: theme.textPrimary }]}>Surcofo</Text>
    </Pressable>
  </View>
);

interface DictionarySectionHeaderProps {
  title: string;
  subtitle: string;
  letter?: string;
  isActiveChapter?: boolean;
  theme: SuryoyeTheme;
  onOpenAlphabetPicker: () => void;
}

export const DictionarySectionHeader: React.FC<DictionarySectionHeaderProps> = ({
  title,
  subtitle,
  letter,
  isActiveChapter,
  theme,
  onOpenAlphabetPicker,
}) => {
  if (letter) {
    return (
      <Pressable
        onPress={() => {
          Haptics.selectionAsync();
          onOpenAlphabetPicker();
        }}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${subtitle}. Tik om een andere letter te kiezen.`}
        style={({ pressed }) => [
          styles.sectionHeader,
          { backgroundColor: theme.background, opacity: pressed ? 0.72 : 1 },
        ]}
      >
        <View style={styles.sectionTitleGroup}>
          <Text style={[styles.sectionTitle, { color: theme.primary }]} numberOfLines={1}>
            {title}
          </Text>
          <ChevronDown size={14} color={theme.primary} />
        </View>
        <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>{subtitle}</Text>
      </Pressable>
    );
  }

  return (
    <View style={[styles.sectionHeader, { backgroundColor: theme.background }]}>
      <Text
        style={[
          styles.sectionTitle,
          { color: isActiveChapter ? theme.primary : theme.textPrimary },
        ]}
        numberOfLines={1}
      >
        {title}
      </Text>
      <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>{subtitle}</Text>
    </View>
  );
};

interface DictionaryEmptyStateProps {
  theme: SuryoyeTheme;
  canReset: boolean;
  onReset: () => void;
}

export const DictionaryEmptyState: React.FC<DictionaryEmptyStateProps> = ({
  theme,
  canReset,
  onReset,
}) => (
  <View
    style={[
      styles.emptyCard,
      { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
    ]}
  >
    <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>Geen woorden gevonden</Text>
    <Text style={[styles.emptyBody, { color: theme.textSecondary }]}>
      Probeer een andere zoekterm in het Nederlands, Latijn of Serto.
    </Text>
    {canReset && (
      <Pressable
        onPress={onReset}
        style={[styles.resetBtn, { backgroundColor: theme.primary }]}
        accessibilityRole="button"
        accessibilityLabel="Zoekopdracht wissen"
      >
        <RotateCcw size={14} color="#FFFFFF" />
        <Text style={styles.resetBtnText}>Opnieuw tonen</Text>
      </Pressable>
    )}
  </View>
);

const styles = StyleSheet.create({
  quickLinksRow: {
    flexDirection: "row",
    gap: 8,
    height: DICT_LAYOUT_HEIGHTS.quickLinks,
    paddingTop: 2,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  quickLink: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    borderRadius: 10,
  },
  quickLinkText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    height: DICT_LAYOUT_HEIGHTS.header,
    paddingTop: 10,
    paddingBottom: 6,
    gap: 8,
  },
  sectionTitleGroup: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  sectionTitle: {
    flexShrink: 1,
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
  },
  sectionSubtitle: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
  },
  emptyCard: {
    marginTop: 24,
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 16,
  },
  emptyBody: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 13,
    textAlign: "center",
  },
  resetBtn: {
    marginTop: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  resetBtnText: {
    color: "#FFFFFF",
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
  },
});
