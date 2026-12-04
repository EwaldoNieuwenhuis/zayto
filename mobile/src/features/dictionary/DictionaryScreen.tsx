import React, { useCallback, useMemo, useRef, useState } from "react";
import { Pressable, SectionList, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { BookText, Languages, RotateCcw, ScrollText } from "lucide-react-native";
import {
  lessonRepository,
  studyContentRepository,
  wordRepository,
} from "../../core/db/repositories";
import type {
  DictionaryWordEntry,
  WordDetailContext,
} from "../../core/db/repositories/WordRepository";
import type { VerbConjugationRow, WordRow } from "../../db/schema";
import { suraytAudio } from "../../engine/audio";
import { useSuryoyeTheme } from "../../theme/colors";
import { SURAYT_FONTS } from "../../theme/typography";
import { AlphabetIndexRail } from "./components/AlphabetIndexRail";
import { DictionaryHeader } from "./components/DictionaryHeader";
import { DictionaryOptionsSheet } from "./components/DictionaryOptionsSheet";
import { DictionaryWordRow } from "./components/DictionaryWordRow";
import { VerbConjugationModal } from "./components/VerbConjugationModal";
import { WordDetailModal } from "./components/WordDetailModal";
import {
  buildDictionarySections,
  computeDictionaryCounts,
  DictionaryFilter,
  DictionarySection,
  DictionarySortMode,
  extractAlphabetIndex,
  filterDictionaryEntries,
} from "./dictionaryModel";

function resolveActiveLessonOrder(): number | null {
  const lessonsWithProgress = lessonRepository.getAllWithProgress();
  if (lessonsWithProgress.length === 0) return null;
  const inProgress = lessonsWithProgress.find(
    (l) => l.chapterState === "in_progress" || l.chapterState === "ready_for_exam"
  );
  if (inProgress) return inProgress.orderIndex;
  const firstUnpassed = lessonsWithProgress.find((l) => l.chapterState !== "passed");
  return firstUnpassed ? firstUnpassed.orderIndex : lessonsWithProgress[0].orderIndex;
}

/**
 * Calm, offline Surayt-Dutch reference screen (Naslag) with a minimal two-layer
 * fixed header, scrolling reference shortcuts, chapter or A-Z grouping,
 * and verified word detail sheets.
 */
export default function DictionaryScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const sectionListRef = useRef<SectionList<DictionaryWordEntry, DictionarySection>>(null);

  const [catalog, setCatalog] = useState<DictionaryWordEntry[]>(() =>
    wordRepository.getDictionaryCatalog()
  );
  const [activeLessonOrder, setActiveLessonOrder] = useState<number | null>(() =>
    resolveActiveLessonOrder()
  );
  const [query, setQuery] = useState("");
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [activeFilter, setActiveFilter] = useState<DictionaryFilter>("all");
  const [sortMode, setSortMode] = useState<DictionarySortMode>("curriculum");
  const [optionsVisible, setOptionsVisible] = useState(false);

  const [selectedEntry, setSelectedEntry] = useState<DictionaryWordEntry | null>(null);
  const [selectedContext, setSelectedContext] = useState<WordDetailContext | null>(null);
  const [selectedVerb, setSelectedVerb] = useState<WordRow | null>(null);
  const [selectedConjugations, setSelectedConjugations] = useState<VerbConjugationRow[]>([]);

  useFocusEffect(
    useCallback(() => {
      setCatalog(wordRepository.getDictionaryCatalog());
      setActiveLessonOrder(resolveActiveLessonOrder());
    }, [])
  );

  const catalogById = useMemo(() => {
    const map = new Map<string, DictionaryWordEntry>();
    for (const entry of catalog) {
      map.set(entry.word.id, entry);
    }
    return map;
  }, [catalog]);

  const counts = useMemo(() => computeDictionaryCounts(catalog, query), [catalog, query]);

  const effectiveFilter: DictionaryFilter =
    activeFilter === "learned" && counts.learned === 0 ? "all" : activeFilter;

  const filteredEntries = useMemo(
    () => filterDictionaryEntries(catalog, query, effectiveFilter),
    [catalog, query, effectiveFilter]
  );

  const sections = useMemo(
    () => buildDictionarySections(filteredEntries, sortMode, activeLessonOrder),
    [filteredEntries, sortMode, activeLessonOrder]
  );

  const alphabetIndex = useMemo(
    () => (sortMode === "az" && query.trim().length === 0 ? extractAlphabetIndex(sections) : []),
    [sections, sortMode, query]
  );

  const recordRecentSearch = useCallback((rawTerm: string) => {
    const trimmed = rawTerm.trim();
    if (trimmed.length < 2) return;
    setRecentSearches((prev) => [trimmed, ...prev.filter((t) => t !== trimmed)].slice(0, 5));
  }, []);

  const handleSelectSuggestion = useCallback(
    (term: string) => {
      setQuery(term);
      recordRecentSearch(term);
    },
    [recordRecentSearch]
  );

  const handlePlayAudio = useCallback((entry: DictionaryWordEntry) => {
    Haptics.selectionAsync();
    suraytAudio.playPronunciation(
      entry.word.id,
      entry.word.audioUrl,
      1.0,
      entry.word.audioAltUrl
    );
  }, []);

  const handleOpenDetail = useCallback((entry: DictionaryWordEntry) => {
    Haptics.selectionAsync();
    setSelectedEntry(entry);
    setSelectedContext(wordRepository.getWordDetailContext(entry.word));
  }, []);

  const handleSelectRelatedWord = useCallback(
    (wordId: string) => {
      const target = catalogById.get(wordId);
      if (!target) return;
      setSelectedEntry(target);
      setSelectedContext(wordRepository.getWordDetailContext(target.word));
    },
    [catalogById]
  );

  const handleOpenConjugations = useCallback((word: WordRow) => {
    setSelectedEntry(null);
    setSelectedConjugations(studyContentRepository.getVerbConjugationsByWordId(word.id));
    setSelectedVerb(word);
  }, []);

  const handleJumpToSection = useCallback((sectionIndex: number) => {
    sectionListRef.current?.scrollToLocation({
      sectionIndex,
      itemIndex: 0,
      animated: true,
      viewOffset: 0,
    });
  }, []);

  const handleResetFilters = useCallback(() => {
    Haptics.selectionAsync();
    setQuery("");
    setActiveFilter("all");
  }, []);

  const showAlphaRail = alphabetIndex.length > 1;
  const hasActiveOptions = sortMode !== "curriculum" || effectiveFilter === "learned";
  const isSearching = query.trim().length > 0;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={["top"]}>
      <DictionaryHeader
        query={query}
        visibleCount={filteredEntries.length}
        learnedCount={counts.learned}
        activeFilter={effectiveFilter}
        hasActiveOptions={hasActiveOptions}
        recentSearches={recentSearches}
        onChangeQuery={setQuery}
        onSubmitSearch={recordRecentSearch}
        onSelectSuggestion={handleSelectSuggestion}
        onOpenOptions={() => setOptionsVisible(true)}
        onClearLearnedFilter={() => setActiveFilter("all")}
      />

      <View style={styles.listWrap}>
        <SectionList
          ref={sectionListRef}
          sections={sections}
          keyExtractor={(item) => item.word.id}
          stickySectionHeadersEnabled
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          initialNumToRender={18}
          maxToRenderPerBatch={22}
          windowSize={7}
          contentContainerStyle={[
            styles.listContent,
            showAlphaRail && styles.listContentWithRail,
          ]}
          onScrollToIndexFailed={() => {
            // Gracefully ignore out-of-window jumps on dynamic row heights
          }}
          ListHeaderComponent={
            !isSearching ? (
              <View style={[styles.quickLinksRow, { borderBottomColor: theme.border }]}>
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    router.push("/alphabet" as any);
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
                    router.push("/reading" as any);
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
                    router.push("/reading?tab=surcofo" as any);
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
            ) : undefined
          }
          renderSectionHeader={({ section }) => (
            <View style={[styles.sectionHeader, { backgroundColor: theme.background }]}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: section.isActiveChapter ? theme.primary : theme.textPrimary },
                ]}
                numberOfLines={1}
              >
                {section.title}
              </Text>
              <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>
                {section.subtitle}
              </Text>
            </View>
          )}
          renderItem={({ item }) => (
            <DictionaryWordRow
              entry={item}
              onPressRow={handleOpenDetail}
              onPressAudio={handlePlayAudio}
            />
          )}
          ListEmptyComponent={
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
                Geen woorden gevonden
              </Text>
              <Text style={[styles.emptyBody, { color: theme.textSecondary }]}>
                Probeer een andere zoekterm in het Nederlands, Latijn of Serto.
              </Text>
              {(isSearching || effectiveFilter !== "all") && (
                <Pressable
                  onPress={handleResetFilters}
                  style={[styles.resetBtn, { backgroundColor: theme.primary }]}
                  accessibilityRole="button"
                  accessibilityLabel="Zoekopdracht wissen"
                >
                  <RotateCcw size={14} color="#FFFFFF" />
                  <Text style={styles.resetBtnText}>Opnieuw tonen</Text>
                </Pressable>
              )}
            </View>
          }
        />

        {showAlphaRail && (
          <AlphabetIndexRail items={alphabetIndex} onSelectSection={handleJumpToSection} />
        )}
      </View>

      <DictionaryOptionsSheet
        visible={optionsVisible}
        sortMode={sortMode}
        activeFilter={effectiveFilter}
        learnedCount={counts.learned}
        onChangeSortMode={setSortMode}
        onChangeFilter={setActiveFilter}
        onClose={() => setOptionsVisible(false)}
      />

      <WordDetailModal
        entry={selectedEntry}
        context={selectedContext}
        onClose={() => setSelectedEntry(null)}
        onOpenConjugations={handleOpenConjugations}
        onSelectRelatedWord={handleSelectRelatedWord}
      />

      <VerbConjugationModal
        word={selectedVerb}
        conjugations={selectedConjugations}
        onClose={() => setSelectedVerb(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  listWrap: { flex: 1, position: "relative" },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  listContentWithRail: {
    paddingRight: 32,
  },
  quickLinksRow: {
    flexDirection: "row",
    gap: 8,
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
    paddingTop: 12,
    paddingBottom: 6,
    gap: 8,
  },
  sectionTitle: {
    flex: 1,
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
