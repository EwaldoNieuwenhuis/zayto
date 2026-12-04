import React, { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import {
  BookText,
  ChevronDown,
  Languages,
  RotateCcw,
  ScrollText,
} from "lucide-react-native";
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
import { AlphabetModeBar } from "./components/AlphabetModeBar";
import { AlphabetPickerModal } from "./components/AlphabetPickerModal";
import { DictionaryHeader } from "./components/DictionaryHeader";
import { DictionaryOptionsSheet } from "./components/DictionaryOptionsSheet";
import { DictionaryWordRow } from "./components/DictionaryWordRow";
import { VerbConjugationModal } from "./components/VerbConjugationModal";
import { WordDetailModal } from "./components/WordDetailModal";
import {
  type AlphabetIndexEntry,
  buildCachedDictionaryView,
  type CachedDictionaryView,
  computePreparedCounts,
  DICT_LAYOUT_HEIGHTS,
  DictionaryFilter,
  DictionaryListItem,
  DictionarySortMode,
  filterPreparedEntries,
  isAlphabeticalSortMode,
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
  const [visualSortMode, setVisualSortMode] = useState<DictionarySortMode>("curriculum");
  const [optionsVisible, setOptionsVisible] = useState(false);
  const [alphabetPickerVisible, setAlphabetPickerVisible] = useState(false);
  const [activeLetter, setActiveLetter] = useState<string | null>(null);
  const sortModeRef = useRef<DictionarySortMode>(sortMode);
  sortModeRef.current = sortMode;
  const retryJumpIndexRef = useRef<number | null>(null);
  const pendingModeRafRef = useRef<number | null>(null);
  const isModeTransitioningRef = useRef(false);

  const listOpacity = useSharedValue(1);
  const listTranslateY = useSharedValue(0);

  const listAnimatedStyle = useAnimatedStyle(() => ({
    opacity: listOpacity.value,
    transform: [{ translateY: listTranslateY.value }],
  }));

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

  const modeCacheRef = useRef<{
    entriesRef: typeof filteredEntries;
    activeLessonOrder: number | null;
    isSearching: boolean;
    views: Map<DictionarySortMode, CachedDictionaryView>;
  }>({
    entriesRef: filteredEntries,
    activeLessonOrder,
    isSearching,
    views: new Map(),
  });

  const cachedView = useMemo(() => {
    const cache = modeCacheRef.current;
    if (
      cache.entriesRef !== filteredEntries ||
      cache.activeLessonOrder !== activeLessonOrder ||
      cache.isSearching !== isSearching
    ) {
      cache.entriesRef = filteredEntries;
      cache.activeLessonOrder = activeLessonOrder;
      cache.isSearching = isSearching;
      cache.views = new Map();
    }

    const existing = cache.views.get(sortMode);
    if (existing) {
      return existing;
    }

    const built = buildCachedDictionaryView(
      filteredEntries,
      sortMode,
      activeLessonOrder,
      !isSearching,
      isSearching
    );
    cache.views.set(sortMode, built);
    return built;
  }, [filteredEntries, sortMode, activeLessonOrder, isSearching]);

  const { flatResult, itemLayouts } = cachedView;
  const isAlphaMode = isAlphabeticalSortMode(sortMode);
  const isVisualAlphaMode = isAlphabeticalSortMode(visualSortMode);
  const primaryRowLanguage: "nl" | "surayt" = sortMode === "az_surayt" ? "surayt" : "nl";

  const alphabetIndex = useMemo(
    () => (isAlphaMode && !isSearching ? flatResult.alphabetIndex : []),
    [flatResult.alphabetIndex, isAlphaMode, isSearching]
  );

  const itemLayoutsRef = useRef(itemLayouts);
  itemLayoutsRef.current = itemLayouts;

  const effectiveActiveLetter = activeLetter ?? alphabetIndex[0]?.letter ?? null;

  useEffect(() => {
    isModeTransitioningRef.current = false;
    listOpacity.value = withTiming(1, {
      duration: 170,
      easing: Easing.out(Easing.cubic),
    });
    listTranslateY.value = withTiming(0, {
      duration: 170,
      easing: Easing.out(Easing.cubic),
    });
  }, [sortMode, listOpacity, listTranslateY]);

  useEffect(() => {
    return () => {
      if (pendingModeRafRef.current !== null) {
        cancelAnimationFrame(pendingModeRafRef.current);
      }
    };
  }, []);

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

  const handleChangeSortMode = useCallback(
    (nextMode: DictionarySortMode) => {
      if (nextMode === visualSortMode && nextMode === sortModeRef.current) return;

      setVisualSortMode(nextMode);
      setActiveLetter(null);
      retryJumpIndexRef.current = null;
      isModeTransitioningRef.current = true;

      listOpacity.value = withTiming(0.35, { duration: 80, easing: Easing.out(Easing.quad) });
      listTranslateY.value = withTiming(6, { duration: 80, easing: Easing.out(Easing.quad) });

      if (pendingModeRafRef.current !== null) {
        cancelAnimationFrame(pendingModeRafRef.current);
      }
      pendingModeRafRef.current = requestAnimationFrame(() => {
        pendingModeRafRef.current = null;
        startTransition(() => {
          setSortMode(nextMode);
        });
      });
    },
    [visualSortMode, listOpacity, listTranslateY]
  );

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

  const getItemLayout = useCallback(
    (_data: ArrayLike<DictionaryListItem> | null | undefined, index: number) => {
      const layout = itemLayouts[index];
      if (!layout) {
        return { length: DICT_LAYOUT_HEIGHTS.wordCompact, offset: 0, index };
      }
      return { length: layout.length, offset: layout.offset, index };
    },
    [itemLayouts]
  );

  const handleJumpToEntry = useCallback((entry: AlphabetIndexEntry) => {
    setActiveLetter(entry.letter);
    retryJumpIndexRef.current = null;
    flatListRef.current?.scrollToIndex({
      index: entry.listIndex,
      animated: false,
      viewPosition: 0,
    });
  }, []);

  const handleScrollToIndexFailed = useCallback(
    (info: { index: number; averageItemLength: number }) => {
      const targetOffset =
        itemLayoutsRef.current[info.index]?.offset ??
        Math.max(0, info.averageItemLength * info.index);
      flatListRef.current?.scrollToOffset({
        offset: targetOffset,
        animated: false,
      });

      if (retryJumpIndexRef.current !== info.index) {
        retryJumpIndexRef.current = info.index;
        requestAnimationFrame(() => {
          flatListRef.current?.scrollToIndex({
            index: info.index,
            animated: false,
            viewPosition: 0,
          });
        });
      }
    },
    []
  );

  const viewabilityConfigRef = useRef({ itemVisiblePercentThreshold: 10 });
  const handleViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: Array<{ item: DictionaryListItem }> }) => {
      if (isModeTransitioningRef.current) return;
      const mode = sortModeRef.current;
      if (!isAlphabeticalSortMode(mode) || viewableItems.length === 0) return;

      for (let i = 0; i < viewableItems.length; i += 1) {
        const entry = viewableItems[i]?.item;
        if (!entry) continue;
        if (entry.type === "header" && entry.letter) {
          setActiveLetter((prev) => (prev === entry.letter ? prev : entry.letter!));
          return;
        }
        if (entry.type === "word") {
          const bucket =
            mode === "az_surayt" ? entry.item.alphabetBucket : entry.item.alphabetBucketNl;
          setActiveLetter((prev) => (prev === bucket ? prev : bucket));
          return;
        }
      }
    }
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
        if (item.letter) {
          return (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setAlphabetPickerVisible(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${item.title}, ${item.subtitle}. Tik om een andere letter te kiezen.`}
              style={({ pressed }) => [
                styles.sectionHeader,
                { backgroundColor: theme.background, opacity: pressed ? 0.72 : 1 },
              ]}
            >
              <View style={styles.sectionTitleGroup}>
                <Text
                  style={[styles.sectionTitle, { color: theme.primary }]}
                  numberOfLines={1}
                >
                  {item.title}
                </Text>
                <ChevronDown size={14} color={theme.primary} />
              </View>
              <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>
                {item.subtitle}
              </Text>
            </Pressable>
          );
        }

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
          primaryLanguage={primaryRowLanguage}
          onPressRow={handleOpenDetail}
          onPressAudio={handlePlayAudio}
        />
      );
    },
    [theme, router, primaryRowLanguage, handleOpenDetail, handlePlayAudio]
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
  const hasActiveOptions = visualSortMode !== "curriculum" || effectiveFilter === "learned";
  const listRenderKey = isSearching ? "search" : sortMode;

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

      {isVisualAlphaMode && !isSearching && (
        <AlphabetModeBar
          activeSortMode={visualSortMode}
          activeLetter={effectiveActiveLetter}
          showPickerButton={showAlphaRail}
          onSelectSortMode={handleChangeSortMode}
          onOpenPicker={() => setAlphabetPickerVisible(true)}
        />
      )}

      <View style={styles.listWrap}>
        <Animated.View style={[styles.listAnimatedWrap, listAnimatedStyle]}>
          <FlatList
            key={listRenderKey}
            ref={flatListRef}
            data={flatResult.items}
            keyExtractor={keyExtractor}
            renderItem={renderItem}
            getItemLayout={getItemLayout}
            stickyHeaderIndices={flatResult.stickyHeaderIndices}
            onViewableItemsChanged={handleViewableItemsChanged.current}
            viewabilityConfig={viewabilityConfigRef.current}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
            initialNumToRender={8}
            maxToRenderPerBatch={8}
            windowSize={5}
            updateCellsBatchingPeriod={25}
            removeClippedSubviews={Platform.OS === "android" && !isAlphaMode}
            contentContainerStyle={[
              styles.listContent,
              showAlphaRail && styles.listContentWithRail,
            ]}
            onScrollToIndexFailed={handleScrollToIndexFailed}
            ListEmptyComponent={emptyComponent}
          />
        </Animated.View>

        {showAlphaRail && (
          <AlphabetIndexRail
            items={alphabetIndex}
            activeLetter={effectiveActiveLetter}
            onSelectEntry={handleJumpToEntry}
          />
        )}
      </View>

      <DictionaryOptionsSheet
        visible={optionsVisible}
        sortMode={visualSortMode}
        activeFilter={effectiveFilter}
        learnedCount={counts.learned}
        onChangeSortMode={handleChangeSortMode}
        onChangeFilter={handleChangeFilter}
        onClose={() => setOptionsVisible(false)}
      />

      {isVisualAlphaMode && (
        <AlphabetPickerModal
          visible={alphabetPickerVisible}
          items={alphabetIndex}
          activeLetter={effectiveActiveLetter}
          sortMode={visualSortMode}
          onChangeSortMode={handleChangeSortMode}
          onSelectEntry={handleJumpToEntry}
          onClose={() => setAlphabetPickerVisible(false)}
        />
      )}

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
  listAnimatedWrap: { flex: 1 },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  listContentWithRail: {
    paddingRight: 46,
  },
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
