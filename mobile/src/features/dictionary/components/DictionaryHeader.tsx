import React, { useState } from "react";
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import * as Haptics from "expo-haptics";
import { Clock, Search, SlidersHorizontal, X } from "lucide-react-native";
import { useSuryoyeTheme } from "../../../theme/colors";
import { SURAYT_FONTS } from "../../../theme/typography";
import { DICTIONARY_SEARCH_EXAMPLES, DictionaryFilter } from "../dictionaryModel";

interface DictionaryHeaderProps {
  query: string;
  visibleCount: number;
  learnedCount: number;
  activeFilter: DictionaryFilter;
  hasActiveOptions: boolean;
  recentSearches: string[];
  onChangeQuery: (text: string) => void;
  onSubmitSearch: (term: string) => void;
  onSelectSuggestion: (term: string) => void;
  onOpenOptions: () => void;
  onClearLearnedFilter: () => void;
}

/**
 * Minimal two-layer fixed header for the Reference (Naslag) screen:
 * a single title/count/options bar and a clean bilingual search input.
 */
export const DictionaryHeader: React.FC<DictionaryHeaderProps> = ({
  query,
  visibleCount,
  learnedCount,
  activeFilter,
  hasActiveOptions,
  recentSearches,
  onChangeQuery,
  onSubmitSearch,
  onSelectSuggestion,
  onOpenOptions,
  onClearLearnedFilter,
}) => {
  const theme = useSuryoyeTheme();
  const [isFocused, setIsFocused] = useState(false);

  const isSearching = query.trim().length > 0;
  const showSuggestions = isFocused && !isSearching;

  const formattedCount = visibleCount.toLocaleString("nl-NL");
  const countLabel = visibleCount === 1 ? "1 woord" : `${formattedCount} woorden`;

  const handleClear = () => {
    Haptics.selectionAsync();
    onChangeQuery("");
  };

  return (
    <View style={styles.container}>
      <View style={styles.titleRow}>
        <Text style={[styles.screenTitle, { color: theme.textPrimary }]}>Naslag</Text>
        <View style={styles.titleRight}>
          <Text style={[styles.countText, { color: theme.textMuted }]}>{countLabel}</Text>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              onOpenOptions();
            }}
            accessibilityRole="button"
            accessibilityLabel="Open lijstopties"
            style={({ pressed }) => [
              styles.optionsBtn,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: hasActiveOptions ? theme.primary : theme.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <SlidersHorizontal
              size={16}
              color={hasActiveOptions ? theme.primary : theme.textSecondary}
            />
            {hasActiveOptions && (
              <View style={[styles.activeDot, { backgroundColor: theme.primary }]} />
            )}
          </Pressable>
        </View>
      </View>

      <View
        style={[
          styles.searchBox,
          {
            backgroundColor: theme.surfaceElevated,
            borderColor: isFocused ? theme.primary : theme.border,
          },
        ]}
      >
        <Search size={17} color={isFocused ? theme.primary : theme.textMuted} />
        <TextInput
          value={query}
          onChangeText={onChangeQuery}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          onSubmitEditing={() => {
            onSubmitSearch(query);
            Keyboard.dismiss();
          }}
          placeholder="Zoek Nederlands of Surayt"
          placeholderTextColor={theme.textMuted}
          style={[styles.searchInput, { color: theme.textPrimary }]}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="Zoek Nederlands of Surayt"
        />
        {query.length > 0 && (
          <Pressable
            onPress={handleClear}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Wis zoekopdracht"
            style={styles.clearBtn}
          >
            <X size={16} color={theme.textMuted} />
          </Pressable>
        )}
      </View>

      {activeFilter === "learned" && (
        <View style={styles.activeFilterRow}>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              onClearLearnedFilter();
            }}
            accessibilityRole="button"
            accessibilityLabel="Wis filter Alleen geleerd"
            style={[
              styles.activeFilterChip,
              { backgroundColor: theme.primarySoft, borderColor: theme.primary },
            ]}
          >
            <Text style={[styles.activeFilterText, { color: theme.primary }]}>
              Alleen geleerd ({learnedCount})
            </Text>
            <X size={13} color={theme.primary} />
          </Pressable>
        </View>
      )}

      {showSuggestions && (
        <View style={styles.suggestionsWrap}>
          {recentSearches.length > 0 && (
            <View style={styles.suggestionRow}>
              <Clock size={12} color={theme.textMuted} />
              {recentSearches.slice(0, 3).map((term) => (
                <Pressable
                  key={`recent_${term}`}
                  onPress={() => {
                    Haptics.selectionAsync();
                    onSelectSuggestion(term);
                    Keyboard.dismiss();
                  }}
                  style={[
                    styles.suggestionChip,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.suggestionText, { color: theme.textPrimary }]}>{term}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <View style={styles.suggestionRow}>
            <Text style={[styles.suggestionLabel, { color: theme.textMuted }]}>Probeer:</Text>
            {DICTIONARY_SEARCH_EXAMPLES.map((example) => (
              <Pressable
                key={`example_${example}`}
                onPress={() => {
                  Haptics.selectionAsync();
                  onSelectSuggestion(example);
                  Keyboard.dismiss();
                }}
                style={[
                  styles.suggestionChip,
                  { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.suggestionText, { color: theme.textSecondary }]}>
                  {example}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  screenTitle: {
    fontSize: 22,
    fontFamily: SURAYT_FONTS.latinBold,
  },
  titleRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  countText: {
    fontSize: 12,
    fontFamily: SURAYT_FONTS.latinBold,
  },
  optionsBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  activeDot: {
    position: "absolute",
    top: 5,
    right: 5,
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    height: 44,
    borderRadius: 12,
    borderWidth: 1.25,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 15,
    fontFamily: SURAYT_FONTS.latinRegular,
    paddingVertical: 0,
  },
  clearBtn: {
    padding: 4,
  },
  activeFilterRow: {
    flexDirection: "row",
    marginTop: 8,
  },
  activeFilterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  activeFilterText: {
    fontSize: 12,
    fontFamily: SURAYT_FONTS.latinBold,
  },
  suggestionsWrap: {
    marginTop: 8,
    gap: 6,
  },
  suggestionRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  suggestionLabel: {
    fontSize: 11,
    fontFamily: SURAYT_FONTS.latinBold,
  },
  suggestionChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  suggestionText: {
    fontSize: 12,
    fontFamily: SURAYT_FONTS.latinRegular,
  },
});
