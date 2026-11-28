import React, { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Delete, Volume2 } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../theme/colors";
import { WordRow } from "../../db/schema";
import {
  formatContextualSertoTile,
  splitSertoGraphemes,
} from "../../engine/suraytLinguistics";
import { suraytAudio } from "../../engine/audio";

interface TileItem {
  idx: number;
  glyph: string;
  contextualGlyph: string;
}

interface SertoTileBuilderProps {
  word: WordRow;
  disabled: boolean;
  onSubmit: (isCorrect: boolean) => void;
}

function shuffleTiles(items: TileItem[]): TileItem[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const SertoTileBuilder: React.FC<SertoTileBuilderProps> = ({
  word,
  disabled,
  onSubmit,
}) => {
  const theme = useSuryoyeTheme();

  const targetGraphemes = useMemo(
    () => splitSertoGraphemes(word.suraytSerto),
    [word.id, word.suraytSerto]
  );

  const shuffledTiles = useMemo(
    () =>
      shuffleTiles(
        targetGraphemes.map((glyph, idx) => ({
          idx,
          glyph,
          contextualGlyph: formatContextualSertoTile(targetGraphemes, idx),
        }))
      ),
    [targetGraphemes]
  );

  const [picked, setPicked] = useState<TileItem[]>([]);

  useEffect(() => {
    setPicked([]);
  }, [word.id]);

  const pickedIds = useMemo(() => new Set(picked.map((p) => p.idx)), [picked]);
  const assembledSerto = picked.map((p) => p.glyph).join("");
  const canCheck = picked.length > 0;

  const handlePickTile = (tile: TileItem) => {
    if (disabled || pickedIds.has(tile.idx)) return;
    Haptics.selectionAsync();
    setPicked((prev) => [...prev, tile]);
  };

  const handleBackspace = () => {
    if (disabled || picked.length === 0) return;
    Haptics.selectionAsync();
    setPicked((prev) => prev.slice(0, -1));
  };

  const handleCheck = () => {
    if (disabled || !canCheck) return;
    const expected = targetGraphemes.join("");
    onSubmit(assembledSerto === expected);
  };

  return (
    <View style={styles.wrapper}>
      {/* Verenigde kaart: Doelwoord + Audio + RTL Opbouwbalk met lege letter-slots */}
      <View
        style={[
          styles.unifiedCard,
          { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
        ]}
      >
        <View style={styles.targetRow}>
          <Text style={[styles.targetNl, { color: theme.textPrimary }]}>
            {word.translationNl}
          </Text>
          <View style={styles.targetRight}>
            <Text style={[styles.slotCounter, { color: theme.textMuted }]}>
              {picked.length}/{targetGraphemes.length}
            </Text>
            {word.audioUrl && (
              <Pressable
                onPress={() => suraytAudio.playPronunciation(word.id, word.audioUrl)}
                style={[styles.audioCircle, { backgroundColor: theme.primarySoft }]}
              >
                <Volume2 size={18} color={theme.primary} />
              </Pressable>
            )}
          </View>
        </View>

        <View
          style={[
            styles.assemblyBar,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          {assembledSerto ? (
            <Text style={[styles.previewSerto, { color: theme.textPrimary }]}>
              {assembledSerto}
            </Text>
          ) : (
            <View style={styles.slotsRow}>
              {targetGraphemes.map((_, slotIdx) => (
                <View
                  key={slotIdx}
                  style={[styles.emptySlot, { borderBottomColor: theme.textMuted }]}
                />
              ))}
            </View>
          )}

          {picked.length > 0 && !disabled && (
            <Pressable onPress={handleBackspace} hitSlop={8} style={styles.backspaceBtn}>
              <Delete size={18} color={theme.textSecondary} />
            </Pressable>
          )}
        </View>
      </View>

      {/* Tactiele keycap-tegels met contextuele ZWJ Serto-vormen */}
      <View style={styles.tilesGrid}>
        {shuffledTiles.map((tile) => {
          const used = pickedIds.has(tile.idx);
          return (
            <Pressable
              key={tile.idx}
              disabled={disabled || used}
              onPress={() => handlePickTile(tile)}
              style={({ pressed }) => [
                styles.tileKeycap,
                {
                  backgroundColor: used ? theme.surface : theme.surfaceElevated,
                  borderColor: theme.border,
                  opacity: used ? 0.25 : pressed ? 0.8 : 1,
                  transform: [{ translateY: pressed && !used ? 2 : 0 }],
                },
              ]}
            >
              <Text style={[styles.tileGlyph, { color: theme.textPrimary }]}>
                {tile.contextualGlyph}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {!disabled && (
        <Pressable
          disabled={!canCheck}
          onPress={handleCheck}
          style={[
            styles.checkBtn,
            {
              backgroundColor: canCheck ? theme.primary : theme.surface,
              borderColor: canCheck ? theme.primary : theme.border,
              borderWidth: canCheck ? 0 : 1,
            },
          ]}
        >
          <Text
            style={[
              styles.checkBtnText,
              { color: canCheck ? "#FFFFFF" : theme.textMuted },
            ]}
          >
            Controleer
          </Text>
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    width: "100%",
  },
  unifiedCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    marginBottom: 22,
  },
  targetRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  targetNl: {
    fontFamily: "NotoSans-Bold",
    fontSize: 22,
    flex: 1,
    paddingRight: 10,
  },
  targetRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  slotCounter: {
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
  },
  audioCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  assemblyBar: {
    height: 76,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  previewSerto: {
    fontFamily: "NotoSansSyriacWestern-Regular",
    fontSize: 40,
    lineHeight: 60,
    writingDirection: "rtl",
    textAlign: "center",
    includeFontPadding: true,
    flex: 1,
  },
  slotsRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    flex: 1,
  },
  emptySlot: {
    width: 26,
    height: 28,
    borderBottomWidth: 2,
    opacity: 0.45,
  },
  backspaceBtn: {
    padding: 6,
    marginLeft: 8,
  },
  tilesGrid: {
    flexDirection: "row-reverse",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 12,
    marginBottom: 24,
  },
  tileKeycap: {
    minWidth: 62,
    height: 62,
    borderRadius: 15,
    borderWidth: 1,
    borderBottomWidth: 3,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  tileGlyph: {
    fontFamily: "NotoSansSyriacWestern-Regular",
    fontSize: 34,
    lineHeight: 50,
    writingDirection: "rtl",
    includeFontPadding: true,
  },
  checkBtn: {
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: "center",
  },
  checkBtnText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 16,
  },
});
