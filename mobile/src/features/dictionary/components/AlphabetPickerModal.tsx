import React from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import { X } from "lucide-react-native";
import { useSuryoyeTheme } from "../../../theme/colors";
import { SURAYT_FONTS } from "../../../theme/typography";
import type { AlphabetIndexEntry, DictionarySortMode } from "../dictionaryModel";

interface AlphabetPickerModalProps {
  visible: boolean;
  items: AlphabetIndexEntry[];
  activeLetter: string | null;
  sortMode: "az_nl" | "az_surayt";
  onChangeSortMode: (mode: DictionarySortMode) => void;
  onSelectEntry: (entry: AlphabetIndexEntry) => void;
  onClose: () => void;
}

/**
 * Accessible A-Z quick-jump sheet with 48x48dp minimum touch targets and an
 * inline Dutch vs. Surayt sort language toggle.
 */
export const AlphabetPickerModal: React.FC<AlphabetPickerModalProps> = ({
  visible,
  items,
  activeLetter,
  sortMode,
  onChangeSortMode,
  onSelectEntry,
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
            <View>
              <Text style={[styles.title, { color: theme.textPrimary }]}>Spring naar letter</Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                Gesorteerd op {sortMode === "az_nl" ? "Nederlands" : "Surayt (Latijn)"}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Sluiten"
              style={styles.closeBtn}
            >
              <X size={20} color={theme.textSecondary} />
            </Pressable>
          </View>

          <View
            style={[
              styles.langToggleRow,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                onChangeSortMode("az_nl");
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: sortMode === "az_nl" }}
              style={[styles.langBtn, sortMode === "az_nl" && { backgroundColor: theme.primary }]}
            >
              <Text
                style={[
                  styles.langBtnText,
                  { color: sortMode === "az_nl" ? "#FFFFFF" : theme.textSecondary },
                ]}
              >
                Nederlands
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                onChangeSortMode("az_surayt");
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: sortMode === "az_surayt" }}
              style={[
                styles.langBtn,
                sortMode === "az_surayt" && { backgroundColor: theme.primary },
              ]}
            >
              <Text
                style={[
                  styles.langBtnText,
                  { color: sortMode === "az_surayt" ? "#FFFFFF" : theme.textSecondary },
                ]}
              >
                Surayt
              </Text>
            </Pressable>
          </View>

          <ScrollView
            style={styles.gridScroll}
            contentContainerStyle={styles.grid}
            showsVerticalScrollIndicator={false}
          >
            {items.map((entry) => {
              const isSelected = activeLetter === entry.letter;
              return (
                <Pressable
                  key={entry.letter}
                  onPress={() => {
                    Haptics.selectionAsync();
                    onClose();
                    requestAnimationFrame(() => onSelectEntry(entry));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Spring naar ${entry.displayTitle}, ${entry.count} woorden`}
                  accessibilityState={{ selected: isSelected }}
                  style={({ pressed }) => [
                    styles.tile,
                    {
                      backgroundColor: isSelected ? theme.primary : theme.surface,
                      borderColor: isSelected ? theme.primary : theme.border,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.tileLetter,
                      { color: isSelected ? "#FFFFFF" : theme.textPrimary },
                    ]}
                    numberOfLines={1}
                  >
                    {entry.letter}
                  </Text>
                  <Text
                    style={[
                      styles.tileCount,
                      { color: isSelected ? "rgba(255,255,255,0.85)" : theme.textMuted },
                    ]}
                    numberOfLines={1}
                  >
                    {entry.count}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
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
    paddingHorizontal: 16,
    paddingBottom: 28,
    maxHeight: "78%",
    gap: 12,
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
  subtitle: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  langToggleRow: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  langBtn: {
    flex: 1,
    flexDirection: "row",
    minHeight: 38,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingHorizontal: 10,
  },
  langBtnText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
  },
  gridScroll: {
    flexGrow: 0,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingBottom: 4,
  },
  tile: {
    width: 52,
    minHeight: 52,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  tileLetter: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 16,
    lineHeight: 20,
  },
  tileCount: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 10,
    lineHeight: 13,
  },
});
