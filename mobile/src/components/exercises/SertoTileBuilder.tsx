import React, { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Delete, Volume2 } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../theme/colors";
import { WordRow } from "../../db/schema";
import { splitSertoGraphemes } from "../../engine/suraytLinguistics";
import { suraytAudio } from "../../engine/audio";

interface TileItem {
  idx: number;
  glyph: string;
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
        targetGraphemes.map((glyph, idx) => ({ idx, glyph }))
      ),
    [targetGraphemes]
  );

  const [picked, setPicked] = useState<TileItem[]>([]);

  useEffect(() => {
    setPicked([]);
  }, [word.id]);

  const pickedIds = useMemo(() => new Set(picked.map((p) => p.idx)), [picked]);
  const assembledSerto = picked.map((p) => p.glyph).join("");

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
    if (disabled || picked.length === 0) return;
    const expected = targetGraphemes.join("");
    const isCorrect = assembledSerto === expected;
    onSubmit(isCorrect);
  };

  return (
    <View style={styles.wrapper}>
      {/* Doelwoord (Nederlands + optionele audio-knop) */}
      <View
        style={[
          styles.targetCard,
          { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.targetNl, { color: theme.textPrimary }]}>
          {word.translationNl}
        </Text>
        {word.audioUrl && (
          <Pressable
            onPress={() => suraytAudio.playPronunciation(word.id, word.audioUrl)}
            style={[styles.audioPill, { backgroundColor: theme.primarySoft }]}
          >
            <Volume2 size={15} color={theme.primary} />
            <Text style={[styles.audioPillText, { color: theme.primary }]}>
              Hoor uitspraak
            </Text>
          </Pressable>
        )}
      </View>

      {/* Live RTL verbonden Serto-opbouwbalk */}
      <View
        style={[
          styles.previewBox,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text
          style={[
            styles.previewSerto,
            {
              color: assembledSerto ? theme.textPrimary : theme.textMuted,
            },
          ]}
        >
          {assembledSerto || "Tik de letters in volgorde (rechts → links)"}
        </Text>

        {picked.length > 0 && !disabled && (
          <Pressable onPress={handleBackspace} hitSlop={8} style={styles.backspaceBtn}>
            <Delete size={18} color={theme.textSecondary} />
          </Pressable>
        )}
      </View>

      {/* Aanklikbare Serto-lettertegels */}
      <View style={styles.tilesGrid}>
        {shuffledTiles.map((tile) => {
          const used = pickedIds.has(tile.idx);
          return (
            <Pressable
              key={tile.idx}
              disabled={disabled || used}
              onPress={() => handlePickTile(tile)}
              style={[
                styles.tileBtn,
                {
                  backgroundColor: used ? theme.surface : theme.surfaceElevated,
                  borderColor: used ? theme.border : theme.primary,
                  opacity: used ? 0.3 : 1,
                },
              ]}
            >
              <Text style={[styles.tileGlyph, { color: theme.textPrimary }]}>
                {tile.glyph}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {!disabled && (
        <Pressable
          disabled={picked.length < targetGraphemes.length}
          onPress={handleCheck}
          style={[
            styles.checkBtn,
            {
              backgroundColor:
                picked.length >= targetGraphemes.length
                  ? theme.primary
                  : theme.border,
            },
          ]}
        >
          <Text style={styles.checkBtnText}>Controleer</Text>
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    width: "100%",
  },
  targetCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 20,
    paddingHorizontal: 16,
    alignItems: "center",
    marginBottom: 14,
  },
  targetNl: {
    fontFamily: "NotoSans-Bold",
    fontSize: 21,
    textAlign: "center",
  },
  audioPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    marginTop: 10,
  },
  audioPillText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
  },
  previewBox: {
    minHeight: 62,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  previewSerto: {
    fontFamily: "NotoSansSyriacWestern-Bold",
    fontSize: 28,
    writingDirection: "rtl",
    textAlign: "right",
    flex: 1,
  },
  backspaceBtn: {
    padding: 6,
    marginLeft: 8,
  },
  tilesGrid: {
    flexDirection: "row-reverse",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 10,
    marginBottom: 18,
  },
  tileBtn: {
    minWidth: 54,
    height: 54,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  tileGlyph: {
    fontFamily: "NotoSansSyriacWestern-Bold",
    fontSize: 28,
    writingDirection: "rtl",
  },
  checkBtn: {
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
  },
  checkBtnText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 15,
    color: "#FFFFFF",
  },
});
