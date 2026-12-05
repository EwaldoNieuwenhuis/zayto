import React, { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft, ArrowUpDown, Play, Search, X } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import {
  AlphabetLetterItem,
  alphabetRepository,
  AlphabetVowelItem,
  ScriptLessonProgressEntry,
  studyContentRepository,
  wordRepository,
} from "../../core/db/repositories";
import { useSuryoyeTheme } from "../../theme/colors";
import { SURAYT_FONTS } from "../../theme/typography";
import { LetterCard } from "./components/LetterCard";
import { LetterDetailModal } from "./components/LetterDetailModal";
import { VowelTabView } from "./components/VowelTabView";
import {
  ALL_ENRICHMENT_WORD_IDS,
  AlphabetLetterFilter,
  AlphabetSortOrder,
  BASE_TO_VARIANT_ORDERS,
  buildMasteredLetterOrderSet,
  buildVowelHubModel,
  enrichLettersWithDictionaryWords,
  filterAndSortLetters,
  getCardAudioTarget,
  isVariantLetter,
} from "./model/alphabetHubModel";

type HubTab = "letters" | "vowels";

/**
 * Structured Surayt Alphabet & Vowels hub:
 * - Shows 22 classical base letters by default with '+N' variant badges and 1-tap filters
 *   for Variants (9), Right-only (11), and quick search.
 * - Shows the unified 7-vowel Surayt system on visible Bet carriers with audio and a
 *   collapsible Classical Zow'e background section.
 */
export default function AlphabetHubScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const { tab } = useLocalSearchParams<{ tab?: string }>();

  const [activeTab, setActiveTab] = useState<HubTab>(() =>
    tab === "vowels" ? "vowels" : "letters"
  );
  const [filter, setFilter] = useState<AlphabetLetterFilter>("base");
  const [sortOrder, setSortOrder] = useState<AlphabetSortOrder>("syriac");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedLetter, setSelectedLetter] = useState<AlphabetLetterItem | null>(null);
  const [scriptProgress, setScriptProgress] = useState<Record<string, ScriptLessonProgressEntry>>(
    () => studyContentRepository.getScriptLessonProgress()
  );

  useFocusEffect(
    useCallback(() => {
      setScriptProgress(studyContentRepository.getScriptLessonProgress());
    }, [])
  );

  const allLetters = useMemo<AlphabetLetterItem[]>(() => {
    const rawLetters = alphabetRepository.getAllLetters("syriac");
    const dictWords = wordRepository.getByIds(ALL_ENRICHMENT_WORD_IDS);
    return enrichLettersWithDictionaryWords(rawLetters, dictWords);
  }, []);
  const allVowels = useMemo<AlphabetVowelItem[]>(() => alphabetRepository.getAllVowels(), []);

  const vowelSummary = useMemo(() => buildVowelHubModel(allVowels), [allVowels]);
  const masteredOrders = useMemo(
    () => buildMasteredLetterOrderSet(scriptProgress),
    [scriptProgress]
  );

  const counts = useMemo(() => {
    let base = 0;
    let variants = 0;
    let rightOnly = 0;
    for (const l of allLetters) {
      if (isVariantLetter(l)) variants += 1;
      else base += 1;
      if (l.joiningType === "right_only") rightOnly += 1;
    }
    return { base, variants, rightOnly };
  }, [allLetters]);

  const visibleLetters = useMemo(
    () => filterAndSortLetters(allLetters, { filter, query: searchQuery, sortOrder }),
    [allLetters, filter, searchQuery, sortOrder]
  );

  const toggleSortOrder = () => {
    Haptics.selectionAsync();
    setSortOrder((prev) => (prev === "syriac" ? "latin" : "syriac"));
  };

  const openPractice = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const focusParam = activeTab === "vowels" ? "vowels" : "letters";
    router.push(`/alphabet/practice?focus=${focusParam}` as any);
  };

  const filterSegments: { key: AlphabetLetterFilter; label: string }[] = [
    { key: "base", label: `Basis (${counts.base})` },
    { key: "variants", label: `Varianten (${counts.variants})` },
    { key: "right_only", label: `Rechts (${counts.rightOnly})` },
  ];

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.background }]}
      edges={["top", "bottom"]}
    >
      <View style={[styles.topBar, { borderBottomColor: theme.border }]}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={10}
          style={styles.backBtn}
          accessibilityLabel="Terug"
        >
          <ArrowLeft size={22} color={theme.textPrimary} />
        </Pressable>

        <View style={styles.titleWrap}>
          <Text style={[styles.title, { color: theme.textPrimary }]} numberOfLines={1}>
            Alfabet
          </Text>
          <Text style={[styles.subtitle, { color: theme.textMuted }]} numberOfLines={1}>
            Serto en klinkers
          </Text>
        </View>

        <Pressable
          onPress={openPractice}
          style={({ pressed }) => [
            styles.practicePill,
            { backgroundColor: theme.primary, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Play size={12} color="#FFFFFF" fill="#FFFFFF" />
          <Text style={styles.practicePillText}>
            {activeTab === "vowels" ? "Oefen klinkers" : "Oefen letters"}
          </Text>
        </Pressable>
      </View>

      <View style={styles.tabRow}>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            setActiveTab("letters");
          }}
          style={[
            styles.tabBtn,
            {
              backgroundColor: activeTab === "letters" ? theme.primary : theme.surfaceElevated,
              borderColor: activeTab === "letters" ? theme.primary : theme.border,
            },
          ]}
        >
          <Text
            style={[
              styles.tabLabel,
              { color: activeTab === "letters" ? "#FFFFFF" : theme.textSecondary },
            ]}
          >
            Letters ({counts.base})
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            setActiveTab("vowels");
          }}
          style={[
            styles.tabBtn,
            {
              backgroundColor: activeTab === "vowels" ? theme.primary : theme.surfaceElevated,
              borderColor: activeTab === "vowels" ? theme.primary : theme.border,
            },
          ]}
        >
          <Text
            style={[
              styles.tabLabel,
              { color: activeTab === "vowels" ? "#FFFFFF" : theme.textSecondary },
            ]}
          >
            Klinkers ({vowelSummary.suraytVowelCount})
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {activeTab === "letters" ? (
          <>
            <View style={styles.searchSortRow}>
              <View
                style={[
                  styles.searchBox,
                  { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                ]}
              >
                <Search size={16} color={theme.textMuted} />
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Zoek letter of klank..."
                  placeholderTextColor={theme.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[styles.searchInput, { color: theme.textPrimary }]}
                />
                {searchQuery.length > 0 && (
                  <Pressable
                    onPress={() => setSearchQuery("")}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Wis zoekopdracht"
                  >
                    <X size={16} color={theme.textMuted} />
                  </Pressable>
                )}
              </View>

              <Pressable
                onPress={toggleSortOrder}
                accessibilityRole="button"
                accessibilityLabel={
                  sortOrder === "syriac"
                    ? "Sorteervolgorde: Olaf naar Taw"
                    : "Sorteervolgorde: A naar Z"
                }
                style={({ pressed }) => [
                  styles.sortBtn,
                  {
                    backgroundColor: theme.surfaceElevated,
                    borderColor: theme.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <ArrowUpDown size={14} color={theme.primary} />
                <Text style={[styles.sortLabel, { color: theme.textPrimary }]} numberOfLines={1}>
                  {sortOrder === "syriac" ? "Olaf → Taw" : "A → Z"}
                </Text>
              </Pressable>
            </View>

            <View
              style={[
                styles.filterTrack,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              {filterSegments.map((seg) => {
                const isActive = searchQuery.trim().length === 0 && filter === seg.key;
                return (
                  <Pressable
                    key={seg.key}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setSearchQuery("");
                      setFilter(seg.key);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                    style={[
                      styles.filterSegment,
                      isActive && [
                        styles.filterSegmentActive,
                        { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                      ],
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterSegmentText,
                        { color: isActive ? theme.primary : theme.textSecondary },
                      ]}
                      numberOfLines={1}
                    >
                      {seg.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {visibleLetters.length === 0 ? (
              <View
                style={[
                  styles.emptyBox,
                  { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                  Geen letters gevonden voor &quot;{searchQuery}&quot;.
                </Text>
              </View>
            ) : (
              <View style={styles.letterGrid}>
                {visibleLetters.map((letter) => {
                  const variantCount =
                    filter === "base" && searchQuery.trim().length === 0
                      ? (BASE_TO_VARIANT_ORDERS[letter.orderSyriac]?.length ?? 0)
                      : 0;
                  return (
                    <LetterCard
                      key={letter.id}
                      letter={letter}
                      audioTarget={getCardAudioTarget(letter)}
                      variantCount={variantCount}
                      isMastered={masteredOrders.has(letter.orderSyriac)}
                      onPress={setSelectedLetter}
                    />
                  );
                })}
              </View>
            )}
          </>
        ) : (
          <VowelTabView vowels={allVowels} />
        )}
      </ScrollView>

      <LetterDetailModal
        letter={selectedLetter}
        allLetters={allLetters}
        onSelectLetter={setSelectedLetter}
        onClose={() => setSelectedLetter(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  backBtn: {
    padding: 4,
  },
  titleWrap: {
    flex: 1,
  },
  title: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 18,
  },
  subtitle: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 11,
  },
  practicePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
  },
  practicePillText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
    color: "#FFFFFF",
  },
  tabRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },
  tabBtn: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 9,
    alignItems: "center",
  },
  tabLabel: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 32,
  },
  searchSortRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
  },
  searchBox: {
    flex: 1,
    height: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 14,
    paddingVertical: 0,
  },
  sortBtn: {
    height: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 11,
  },
  sortLabel: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
  },
  filterTrack: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 3,
    marginBottom: 12,
  },
  filterSegment: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "transparent",
  },
  filterSegmentActive: {
    elevation: 1,
  },
  filterSegmentText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
  },
  letterGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  emptyBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
  },
  emptyText: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 14,
    textAlign: "center",
  },
});
