import React, { startTransition, useCallback, useMemo, useRef, useState } from "react";
import { FlatList, Platform, Pressable, StyleSheet, Text, View } from "react-native";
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
  buildDictionaryFlatItems,
  computePreparedCounts,
  DictionaryFilter,
  DictionaryListItem,
  DictionarySortMode,
  filterPreparedEntries,
  prepareDictionaryEntries,
} from "./dictionaryModel";

const keyExtractor = (item: DictionaryListItem): string => item.key;

function resolveActiveLessonMeta(): { orderIndex: number | null; cefrLevel: string | null } {
  const lessonsWithProgress = lessonRepository.getAllWithProgress();
  if (lessonsWithProgress.length === 0) {
    return { orderIndex: null, cefrLevel: null };
  }
  const inProgress = lessonsWithProgress.find(
    (l) => l.chapterState === "in_progress" || l.chapterState === "ready_for_exam"
  );
  if (inProgress) {
    return { orderIndex: inProgress.orderIndex, cefrLevel: inProgress.cefrLevel ?? null };
  }
  const firstUnpassed = lessonsWithProgress.find((l) => l.chapterState !== "passed");
  const target = firstUnpassed ?? lessonsWithProgress[0];
  return { orderIndex: target.orderIndex, cefrLevel: target.cefrLevel ?? null };
}

/**
 * High-performance offline Surayt-Dutch reference screen (Naslag) powered by
 * precomputed display entries, a flattened FlatList with sticky headers,
 * and non-blocking sort/filter transitions.
 */
export default function DictionaryScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const flatListRef = useRef<FlatList<DictionaryListItem>>(null);

  const [catalog, setCatalog] = useState<DictionaryWordEntry[]>(() =>
    wordRepository.getDictionaryCatalog()
  );
  const [activeLessonMeta, setActiveLessonMeta] = useState<{
    orderIndex: number | null;
    cefrLevel: string | null;
  }>(() => resolveActiveLessonMeta());
  const activeLessonOrder = activeLessonMeta.orderIndex;
  const activeCefrLevel = activeLessonMeta.cefrLevel;
  const [query, setQuery] = useState("");
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [activeFilter, setActiveFilter] = useState<DictionaryFilter>("all");
  const [sortMode, setSortMode] = useState<DictionarySortMode>("curriculum");
  const [optionsVisible, setOptionsVisible] = useState(false);

  const [selectedEntry, setSelectedEntry] = useState<DictionaryWordEntry | null>(null);
  const [detailHistory, setDetailHistory] = useState<DictionaryWordEntry[]>([]);
  const [selectedContext, setSelectedContext] = useState<WordDetailContext | null>(null);
  const [selectedVerb, setSelectedVerb] = useState<WordRow | null>(null);
  const [selectedConjugations, setSelectedConjugations] = useState<VerbConjugationRow[]>([]);

  useFocusEffect(
    useCallback(() => {
      setCatalog(wordRepository.getDictionaryCatalog());
      setActiveLessonMeta(resolveActiveLessonMeta());
    }, [])
  );

  const preparedCatalog = useMemo(() => prepareDictionaryEntries(catalog), [catalog]);

  const catalogById = useMemo(() => {
    const map = new Map<string, DictionaryWordEntry>();
    for (let i = 0; i < catalog.length; i += 1) {
      map.set(catalog[i].word.id, catalog[i]);
    }
    return map;
  }, [catalog]);

  const counts = useMemo(
    () => computePreparedCounts(preparedCatalog, query),
    [preparedCatalog, query]
  );

  const effectiveFilter: DictionaryFilter =
    activeFilter === "learned" && counts.learned === 0 ? "all" : activeFilter;

  const filteredEntries = useMemo(
    () => filterPreparedEntries(preparedCatalog, query, effectiveFilter),
    [preparedCatalog, query, effectiveFilter]
  );

  const isSearching = query.trim().length > 0;

  const flatResult = useMemo(
    () =>
      buildDictionaryFlatItems(
        filteredEntries,
        sortMode,
        activeLessonOrder,
        !isSearching,
        isSearching
      ),
    [filteredEntries, sortMode, activeLessonOrder, isSearching]
  );

  const alphabetIndex = useMemo(
    () => (sortMode === "az" && !isSearching ? flatResult.alphabetIndex : []),
    [flatResult.alphabetIndex, sortMode, isSearching]
  );

  const handleChangeQuery = useCallback((nextQuery: string) => {
    setQuery(nextQuery);
    flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);

  const recordRecentSearch = useCallback((rawTerm: string) => {
    const trimmed = rawTerm.trim();
    if (trimmed.length < 2) return;
    setRecentSearches((prev) => [trimmed, ...prev.filter((t) => t !== trimmed)].slice(0, 5));
  }, []);

  const handleSelectSuggestion = useCallback(
    (term: string) => {
      handleChangeQuery(term);
      recordRecentSearch(term);
    },
    [handleChangeQuery, recordRecentSearch]
  );

  const handleChangeSortMode = useCallback((nextMode: DictionarySortMode) => {
    flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
    startTransition(() => {
      setSortMode(nextMode);
    });
  }, []);

  const handleChangeFilter = useCallback((nextFilter: DictionaryFilter) => {
    flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
    startTransition(() => {
      setActiveFilter(nextFilter);
    });
  }, []);

  const handlePlayAudio = useCallback((entry: DictionaryWordEntry) => {
    suraytAudio.togglePronunciation(
      entry.word.id,
      entry.word.audioUrl,
      1.0,
      entry.word.audioAltUrl
    );
  }, []);

  const handleOpenDetail = useCallback(
    (entry: DictionaryWordEntry) => {
      Haptics.selectionAsync();
      setDetailHistory([]);
      setSelectedEntry(entry);
      setSelectedContext(wordRepository.getWordDetailContext(entry.word, catalog));
    },
    [catalog]
  );

  const handleSelectRelatedWord = useCallback(
    (wordId: string) => {
      const target = catalogById.get(wordId);
      if (!target) return;
      if (selectedEntry) {
        setDetailHistory((prev) => [...prev, selectedEntry]);
      }
      setSelectedEntry(target);
      setSelectedContext(wordRepository.getWordDetailContext(target.word, catalog));
    },
    [catalog, catalogById, selectedEntry]
  );

  const handleNavigateBackDetail = useCallback(() => {
    setDetailHistory((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setSelectedEntry(previous);
      setSelectedContext(wordRepository.getWordDetailContext(previous.word, catalog));
      return prev.slice(0, -1);
    });
  }, [catalog]);

  const handleCloseDetail = useCallback(() => {
    setSelectedEntry(null);
    setDetailHistory([]);
  }, []);

  const handleOpenConjugations = useCallback((word: WordRow) => {
    setSelectedEntry(null);
    setSelectedConjugations(studyContentRepository.getVerbConjugationsByWordId(word.id));
    setSelectedVerb(word);
  }, []);

  const handleJumpToIndex = useCallback((listIndex: number) => {
    flatListRef.current?.scrollToIndex({
      index: listIndex,
      animated: false,
      viewPosition: 0,
    });
  }, []);

  const handleScrollToIndexFailed = useCallback(
    (info: { index: number; averageItemLength: number }) => {
      flatListRef.current?.scrollToOffset({
        offset: Math.max(0, info.averageItemLength * info.index),
        animated: false,
      });
    },
    []
  );

  const handleResetFilters = useCallback(() => {
    Haptics.selectionAsync();
    handleChangeQuery("");
    startTransition(() => {
      setActiveFilter("all");
    });
  }, [handleChangeQuery]);

  const renderItem = useCallback(
    ({ item }: { item: DictionaryListItem }) => {
      if (item.type === "quick_links") {
        return (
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
        );
      }

      if (item.type === "header") {
        return (
          <View style={[styles.sectionHeader, { backgroundColor: theme.background }]}>
            <Text
              style={[
                styles.sectionTitle,
                { color: item.isActiveChapter ? theme.primary : theme.textPrimary },
              ]}
              numberOfLines={1}
            >
              {item.title}
            </Text>
            <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>
              {item.subtitle}
            </Text>
          </View>
        );
      }

      return (
        <DictionaryWordRow
          item={item.item}
          theme={theme}
          onPressRow={handleOpenDetail}
          onPressAudio={handlePlayAudio}
        />
      );
    },
    [theme, router, handleOpenDetail, handlePlayAudio]
  );

  const emptyComponent = useMemo(
    () => (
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
    ),
    [theme, isSearching, effectiveFilter, handleResetFilters]
  );

  const showAlphaRail = alphabetIndex.length > 1;
  const hasActiveOptions = sortMode !== "curriculum" || effectiveFilter === "learned";

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={["top"]}>
      <DictionaryHeader
        query={query}
        visibleCount={filteredEntries.length}
        learnedCount={counts.learned}
        activeFilter={effectiveFilter}
        hasActiveOptions={hasActiveOptions}
        recentSearches={recentSearches}
        onChangeQuery={handleChangeQuery}
        onSubmitSearch={recordRecentSearch}
        onSelectSuggestion={handleSelectSuggestion}
        onOpenOptions={() => setOptionsVisible(true)}
        onClearLearnedFilter={() => handleChangeFilter("all")}
      />

      <View style={styles.listWrap}>
        <FlatList
          ref={flatListRef}
          data={flatResult.items}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          stickyHeaderIndices={flatResult.stickyHeaderIndices}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={5}
          updateCellsBatchingPeriod={25}
          removeClippedSubviews={Platform.OS === "android"}
          contentContainerStyle={[
            styles.listContent,
            showAlphaRail && styles.listContentWithRail,
          ]}
          onScrollToIndexFailed={handleScrollToIndexFailed}
          ListEmptyComponent={emptyComponent}
        />

        {showAlphaRail && (
          <AlphabetIndexRail items={alphabetIndex} onSelectIndex={handleJumpToIndex} />
        )}
      </View>

      <DictionaryOptionsSheet
        visible={optionsVisible}
        sortMode={sortMode}
        activeFilter={effectiveFilter}
        learnedCount={counts.learned}
        onChangeSortMode={handleChangeSortMode}
        onChangeFilter={handleChangeFilter}
        onClose={() => setOptionsVisible(false)}
      />

      <WordDetailModal
        entry={selectedEntry}
        context={selectedContext}
        previousEntry={detailHistory.length > 0 ? detailHistory[detailHistory.length - 1] : null}
        userCefrLevel={activeCefrLevel}
        onClose={handleCloseDetail}
        onNavigateBack={handleNavigateBackDetail}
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
