import React, { useCallback, useMemo, useRef } from "react";
import { FlatList, Platform, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useSuryoyeTheme } from "../../theme/colors";
import { AlphabetIndexRail } from "./components/AlphabetIndexRail";
import { AlphabetModeBar } from "./components/AlphabetModeBar";
import { AlphabetPickerModal } from "./components/AlphabetPickerModal";
import { DictionaryHeader } from "./components/DictionaryHeader";
import {
  DictionaryEmptyState,
  DictionaryQuickLinksBar,
  DictionarySectionHeader,
} from "./components/DictionaryListChrome";
import { DictionaryOptionsSheet } from "./components/DictionaryOptionsSheet";
import { DictionaryWordRow } from "./components/DictionaryWordRow";
import { VerbConjugationModal } from "./components/VerbConjugationModal";
import { WordDetailModal } from "./components/WordDetailModal";
import { type DictionaryListItem, isAlphabeticalSortMode } from "./dictionaryModel";
import { useDictionaryController } from "./useDictionaryController";

const keyExtractor = (item: DictionaryListItem): string => item.key;

/**
 * High-performance offline Surayt-Dutch reference screen (Naslag) powered by
 * precomputed display entries, a flattened FlatList with sticky headers,
 * and non-blocking sort/filter transitions.
 */
export default function DictionaryScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const flatListRef = useRef<FlatList<DictionaryListItem>>(null);
  const ctrl = useDictionaryController(flatListRef);

  const handleNavigate = useCallback(
    (path: string) => {
      router.push(path as any);
    },
    [router]
  );

  const handleOpenAlphabetPicker = useCallback(() => {
    ctrl.setAlphabetPickerVisible(true);
  }, [ctrl]);

  const renderItem = useCallback(
    ({ item }: { item: DictionaryListItem }) => {
      if (item.type === "quick_links") {
        return <DictionaryQuickLinksBar theme={theme} onNavigate={handleNavigate} />;
      }

      if (item.type === "header") {
        return (
          <DictionarySectionHeader
            title={item.title}
            subtitle={item.subtitle}
            letter={item.letter}
            isActiveChapter={item.isActiveChapter}
            theme={theme}
            onOpenAlphabetPicker={handleOpenAlphabetPicker}
          />
        );
      }

      return (
        <DictionaryWordRow
          item={item.item}
          theme={theme}
          primaryLanguage={ctrl.primaryRowLanguage}
          onPressRow={ctrl.handleOpenDetail}
          onPressAudio={ctrl.handlePlayAudio}
        />
      );
    },
    [
      theme,
      handleNavigate,
      handleOpenAlphabetPicker,
      ctrl.primaryRowLanguage,
      ctrl.handleOpenDetail,
      ctrl.handlePlayAudio,
    ]
  );

  const emptyComponent = useMemo(
    () => (
      <DictionaryEmptyState
        theme={theme}
        canReset={ctrl.isSearching || ctrl.effectiveFilter !== "all"}
        onReset={ctrl.handleResetFilters}
      />
    ),
    [theme, ctrl.isSearching, ctrl.effectiveFilter, ctrl.handleResetFilters]
  );

  const showAlphaRail = ctrl.alphabetIndex.length > 1;
  const hasActiveOptions =
    ctrl.visualSortMode !== "curriculum" || ctrl.effectiveFilter === "learned";
  const listRenderKey = ctrl.isSearching ? "search" : ctrl.sortMode;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={["top"]}>
      <DictionaryHeader
        query={ctrl.query}
        visibleCount={ctrl.filteredEntries.length}
        learnedCount={ctrl.counts.learned}
        activeFilter={ctrl.effectiveFilter}
        hasActiveOptions={hasActiveOptions}
        recentSearches={ctrl.recentSearches}
        onChangeQuery={ctrl.handleChangeQuery}
        onSubmitSearch={ctrl.recordRecentSearch}
        onSelectSuggestion={ctrl.handleSelectSuggestion}
        onOpenOptions={() => ctrl.setOptionsVisible(true)}
        onClearLearnedFilter={() => ctrl.handleChangeFilter("all")}
      />

      {isAlphabeticalSortMode(ctrl.visualSortMode) && !ctrl.isSearching && (
        <AlphabetModeBar
          activeSortMode={ctrl.visualSortMode}
          activeLetter={ctrl.effectiveActiveLetter}
          showPickerButton={showAlphaRail}
          onSelectSortMode={ctrl.handleChangeSortMode}
          onOpenPicker={handleOpenAlphabetPicker}
        />
      )}

      <View style={styles.listWrap}>
        <Animated.View style={[styles.listAnimatedWrap, ctrl.listAnimatedStyle]}>
          <FlatList
            key={listRenderKey}
            ref={flatListRef}
            data={ctrl.flatResult.items}
            keyExtractor={keyExtractor}
            renderItem={renderItem}
            getItemLayout={ctrl.getItemLayout}
            stickyHeaderIndices={ctrl.flatResult.stickyHeaderIndices}
            onViewableItemsChanged={ctrl.handleViewableItemsChanged.current}
            viewabilityConfig={ctrl.viewabilityConfigRef.current}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
            initialNumToRender={8}
            maxToRenderPerBatch={8}
            windowSize={5}
            updateCellsBatchingPeriod={25}
            removeClippedSubviews={Platform.OS === "android" && !ctrl.isAlphaMode}
            contentContainerStyle={[
              styles.listContent,
              showAlphaRail && styles.listContentWithRail,
            ]}
            onScrollToIndexFailed={ctrl.handleScrollToIndexFailed}
            ListEmptyComponent={emptyComponent}
          />
        </Animated.View>

        {showAlphaRail && (
          <AlphabetIndexRail
            items={ctrl.alphabetIndex}
            activeLetter={ctrl.effectiveActiveLetter}
            onSelectEntry={ctrl.handleJumpToEntry}
          />
        )}
      </View>

      <DictionaryOptionsSheet
        visible={ctrl.optionsVisible}
        sortMode={ctrl.visualSortMode}
        activeFilter={ctrl.effectiveFilter}
        learnedCount={ctrl.counts.learned}
        onChangeSortMode={ctrl.handleChangeSortMode}
        onChangeFilter={ctrl.handleChangeFilter}
        onClose={() => ctrl.setOptionsVisible(false)}
      />

      {isAlphabeticalSortMode(ctrl.visualSortMode) && (
        <AlphabetPickerModal
          visible={ctrl.alphabetPickerVisible}
          items={ctrl.alphabetIndex}
          activeLetter={ctrl.effectiveActiveLetter}
          sortMode={ctrl.visualSortMode}
          onChangeSortMode={ctrl.handleChangeSortMode}
          onSelectEntry={ctrl.handleJumpToEntry}
          onClose={() => ctrl.setAlphabetPickerVisible(false)}
        />
      )}

      <WordDetailModal
        entry={ctrl.selectedEntry}
        context={ctrl.selectedContext}
        previousEntry={
          ctrl.detailHistory.length > 0 ? ctrl.detailHistory[ctrl.detailHistory.length - 1] : null
        }
        userCefrLevel={ctrl.activeCefrLevel}
        onClose={ctrl.handleCloseDetail}
        onNavigateBack={ctrl.handleNavigateBackDetail}
        onOpenConjugations={ctrl.handleOpenConjugations}
        onSelectRelatedWord={ctrl.handleSelectRelatedWord}
      />

      <VerbConjugationModal
        word={ctrl.selectedVerb}
        conjugations={ctrl.selectedConjugations}
        onClose={() => ctrl.setSelectedVerb(null)}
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
});
