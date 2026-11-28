import React, { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Delete, Volume2 } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../theme/colors";
import { padSertoText } from "../../theme/typography";
import { WordRow } from "../../db/schema";
import { buildSertoTileChunks } from "../../engine/suraytLinguistics";
import { suraytAudio } from "../../engine/audio";

interface TileItem {
  idx: number;
  raw: string;
  display: string;
}

interface SertoTileBuilderProps {
  word: WordRow;
  disabled: boolean;
  onSubmit: (isCorrect: boolean) => void;
  extraDistractorTiles?: string[];
  examMode?: boolean;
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
  extraDistractorTiles,
  examMode = false,
}) => {
  const theme = useSuryoyeTheme();

  const targetChunks = useMemo(
    () => buildSertoTileChunks(word.suraytSerto),
    [word.id, word.suraytSerto]
  );

  const distractorKey = (extraDistractorTiles ?? []).join("|");

  const shuffledTiles = useMemo(() => {
    const baseItems: TileItem[] = targetChunks.map((chunk, idx) => ({
      idx,
      raw: chunk.raw,
      display: chunk.display,
    }));
    const distractorItems: TileItem[] = (extraDistractorTiles ?? []).map(
      (raw, offset) => ({
        idx: targetChunks.length + offset,
        raw,
        display: raw,
      })
    );
    return shuffleTiles([...baseItems, ...distractorItems]);
  }, [targetChunks, distractorKey]);

  const [picked, setPicked] = useState<TileItem[]>([]);

  useEffect(() => {
    setPicked([]);
  }, [word.id]);

  const pickedIds = useMemo(() => new Set(picked.map((p) => p.idx)), [picked]);
  const assembledSerto = picked.map((p) => p.raw).join("");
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
    const expected = targetChunks.map((c) => c.raw).join("");
    onSubmit(assembledSerto === expected);
  };

  return (
    <View style={styles.wrapper}>
      {/* Verenigde kaart: Doelwoord + Teller + Audio + Auto-scaling RTL Opbouwbalk */}
      <View
        style={[
          styles.unifiedCard,
          { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
        ]}
      >
        <View style={styles.targetRow}>
          <Text
            selectable={!examMode}
            style={[styles.targetNl, { color: theme.textPrimary }]}
          >
            {word.translationNl}
          </Text>
          {!examMode && (
            <View style={styles.targetRight}>
              <Text style={[styles.slotCounter, { color: theme.textMuted }]}>
                {picked.length}/{targetChunks.length}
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
          )}
        </View>

        <View
          style={[
            styles.assemblyBar,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          {assembledSerto ? (
            <Text
              selectable={!examMode}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.62}
              style={[styles.previewSerto, { color: theme.textPrimary }]}
            >
              {padSertoText(assembledSerto)}
            </Text>
          ) : examMode ? (
            <Text
              selectable={false}
              style={[styles.examPlaceholder, { color: theme.textMuted }]}
            >
              Tik op de juiste Serto-tegels...
            </Text>
          ) : (
            <View style={styles.slotsRow}>
              {targetChunks.map((_, slotIdx) => (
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

      {/* Ruime, niet-clippende tactiele keycap-tegels (2-letter chunks bij lange woorden) */}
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
              <Text
                selectable={false}
                style={[styles.tileGlyph, { color: theme.textPrimary }]}
              >
                {padSertoText(tile.display)}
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
    minHeight: 88,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  previewSerto: {
    fontFamily: "NotoSansSyriacWestern-Regular",
    fontSize: 42,
    lineHeight: 66,
    writingDirection: "rtl",
    textAlign: "center",
    includeFontPadding: true,
    paddingTop: 4,
    paddingBottom: 4,
    paddingHorizontal: 12,
    flex: 1,
  },
  slotsRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
    flex: 1,
  },
  emptySlot: {
    width: 34,
    height: 28,
    borderBottomWidth: 2,
    opacity: 0.45,
  },
  examPlaceholder: {
    fontFamily: "NotoSans-Regular",
    fontSize: 14,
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
    minWidth: 92,
    minHeight: 80,
    borderRadius: 16,
    borderWidth: 1,
    borderBottomWidth: 3,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  tileGlyph: {
    fontFamily: "NotoSansSyriacWestern-Regular",
    fontSize: 36,
    lineHeight: 62,
    writingDirection: "rtl",
    textAlign: "center",
    includeFontPadding: true,
    paddingTop: 4,
    paddingBottom: 4,
    paddingHorizontal: 10,
    flexShrink: 0,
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
