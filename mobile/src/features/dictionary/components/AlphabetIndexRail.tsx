import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../../theme/colors";
import { SURAYT_FONTS } from "../../../theme/typography";
import type { AlphabetIndexEntry } from "../dictionaryModel";

interface AlphabetIndexRailProps {
  items: AlphabetIndexEntry[];
  onSelectIndex: (listIndex: number) => void;
}

/**
 * Compact right-edge A-Z quick-jump rail shown in alphabetical dictionary mode.
 */
export const AlphabetIndexRail: React.FC<AlphabetIndexRailProps> = React.memo(
  ({ items, onSelectIndex }) => {
    const theme = useSuryoyeTheme();

    if (items.length <= 1) return null;

    return (
      <View
        style={[
          styles.rail,
          { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
        ]}
        pointerEvents="box-none"
      >
        {items.map((item) => (
          <Pressable
            key={item.letter}
            onPress={() => {
              Haptics.selectionAsync();
              onSelectIndex(item.listIndex);
            }}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={`Spring naar letter ${item.letter}`}
            style={styles.letterBtn}
          >
            <Text style={[styles.letterText, { color: theme.primary }]}>{item.letter}</Text>
          </Pressable>
        ))}
      </View>
    );
  }
);

AlphabetIndexRail.displayName = "AlphabetIndexRail";

const styles = StyleSheet.create({
  rail: {
    position: "absolute",
    right: 4,
    top: 10,
    bottom: 10,
    width: 22,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "space-evenly",
    paddingVertical: 4,
  },
  letterBtn: {
    width: 22,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 1,
  },
  letterText: {
    fontSize: 10,
    fontFamily: SURAYT_FONTS.latinBold,
  },
});
