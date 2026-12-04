import React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import { ArrowDownAZ, BookMarked, Check, X } from "lucide-react-native";
import { useSuryoyeTheme } from "../../../theme/colors";
import { SURAYT_FONTS } from "../../../theme/typography";
import type { DictionaryFilter, DictionarySortMode } from "../dictionaryModel";

interface DictionaryOptionsSheetProps {
  visible: boolean;
  sortMode: DictionarySortMode;
  activeFilter: DictionaryFilter;
  learnedCount: number;
  onChangeSortMode: (mode: DictionarySortMode) => void;
  onChangeFilter: (filter: DictionaryFilter) => void;
  onClose: () => void;
}

/**
 * Compact bottom-sheet modal holding list ordering (Leerpad vs. A-Z)
 * and the optional learned-only filter (only shown once the learner has learned words).
 */
export const DictionaryOptionsSheet: React.FC<DictionaryOptionsSheetProps> = ({
  visible,
  sortMode,
  activeFilter,
  learnedCount,
  onChangeSortMode,
  onChangeFilter,
  onClose,
}) => {
  const theme = useSuryoyeTheme();

  if (!visible) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.sheet,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
          ]}
        >
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: theme.textPrimary }]}>Lijstopties</Text>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Sluiten"
            >
              <X size={20} color={theme.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>VOLGORDE</Text>
            <View style={styles.optionGroup}>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  onClose();
                  requestAnimationFrame(() => onChangeSortMode("curriculum"));
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: sortMode === "curriculum" }}
                style={[
                  styles.optionRow,
                  {
                    backgroundColor:
                      sortMode === "curriculum" ? theme.primarySoft : theme.surface,
                    borderColor: sortMode === "curriculum" ? theme.primary : theme.border,
                  },
                ]}
              >
                <BookMarked
                  size={16}
                  color={sortMode === "curriculum" ? theme.primary : theme.textSecondary}
                />
                <View style={styles.optionTextWrap}>
                  <Text style={[styles.optionTitle, { color: theme.textPrimary }]}>
                    Leerpad (per les)
                  </Text>
                  <Text style={[styles.optionSub, { color: theme.textSecondary }]}>
                    Huidige les bovenaan
                  </Text>
                </View>
                {sortMode === "curriculum" && <Check size={16} color={theme.primary} />}
              </Pressable>

              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  onClose();
                  requestAnimationFrame(() => onChangeSortMode("az_nl"));
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: sortMode === "az_nl" }}
                style={[
                  styles.optionRow,
                  {
                    backgroundColor:
                      sortMode === "az_nl" ? theme.primarySoft : theme.surface,
                    borderColor: sortMode === "az_nl" ? theme.primary : theme.border,
                  },
                ]}
              >
                <ArrowDownAZ
                  size={16}
                  color={sortMode === "az_nl" ? theme.primary : theme.textSecondary}
                />
                <View style={styles.optionTextWrap}>
                  <Text style={[styles.optionTitle, { color: theme.textPrimary }]}>
                    Alfabetisch: Nederlands
                  </Text>
                  <Text style={[styles.optionSub, { color: theme.textSecondary }]}>
                    Sorteer op Nederlandse beginletter
                  </Text>
                </View>
                {sortMode === "az_nl" && <Check size={16} color={theme.primary} />}
              </Pressable>

              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  onClose();
                  requestAnimationFrame(() => onChangeSortMode("az_surayt"));
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: sortMode === "az_surayt" }}
                style={[
                  styles.optionRow,
                  {
                    backgroundColor:
                      sortMode === "az_surayt" ? theme.primarySoft : theme.surface,
                    borderColor: sortMode === "az_surayt" ? theme.primary : theme.border,
                  },
                ]}
              >
                <ArrowDownAZ
                  size={16}
                  color={sortMode === "az_surayt" ? theme.primary : theme.textSecondary}
                />
                <View style={styles.optionTextWrap}>
                  <Text style={[styles.optionTitle, { color: theme.textPrimary }]}>
                    Alfabetisch: Surayt
                  </Text>
                  <Text style={[styles.optionSub, { color: theme.textSecondary }]}>
                    Sorteer op Latijnse Surayt-beginletter
                  </Text>
                </View>
                {sortMode === "az_surayt" && <Check size={16} color={theme.primary} />}
              </Pressable>
            </View>
          </View>

          {learnedCount > 0 && (
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>FILTER</Text>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  const nextFilter: DictionaryFilter =
                    activeFilter === "learned" ? "all" : "learned";
                  onClose();
                  requestAnimationFrame(() => onChangeFilter(nextFilter));
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: activeFilter === "learned" }}
                style={[
                  styles.optionRow,
                  {
                    backgroundColor:
                      activeFilter === "learned" ? theme.primarySoft : theme.surface,
                    borderColor: activeFilter === "learned" ? theme.primary : theme.border,
                  },
                ]}
              >
                <View style={styles.optionTextWrap}>
                  <Text style={[styles.optionTitle, { color: theme.textPrimary }]}>
                    Alleen geleerde woorden ({learnedCount})
                  </Text>
                  <Text style={[styles.optionSub, { color: theme.textSecondary }]}>
                    Toon alleen woorden die je al geoefend hebt
                  </Text>
                </View>
                {activeFilter === "learned" && <Check size={16} color={theme.primary} />}
              </Pressable>
            </View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    paddingTop: 16,
    paddingHorizontal: 18,
    paddingBottom: 28,
    gap: 16,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 17,
  },
  section: {
    gap: 8,
  },
  sectionLabel: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
    letterSpacing: 0.8,
  },
  optionGroup: {
    gap: 8,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  optionTextWrap: {
    flex: 1,
  },
  optionTitle: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 14,
  },
  optionSub: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    marginTop: 1,
  },
});
