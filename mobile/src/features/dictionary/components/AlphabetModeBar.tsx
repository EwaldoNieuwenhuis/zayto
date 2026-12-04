import React, { useCallback, useEffect, useState } from "react";
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { Grid2x2 } from "lucide-react-native";
import { useSuryoyeTheme } from "../../../theme/colors";
import { SURAYT_FONTS } from "../../../theme/typography";
import type { DictionarySortMode } from "../dictionaryModel";

const TRACK_PADDING = 3;
const PILL_SPRING_CONFIG = {
  damping: 24,
  stiffness: 320,
  mass: 0.7,
};

interface AlphabetModeBarProps {
  activeSortMode: "az_nl" | "az_surayt";
  activeLetter: string | null;
  showPickerButton: boolean;
  onSelectSortMode: (mode: DictionarySortMode) => void;
  onOpenPicker: () => void;
}

/**
 * Animated segmented language toggle (Nederlands vs. Surayt) with a UI-thread
 * Reanimated sliding indicator pill and a compact A-Z grid trigger button.
 */
export const AlphabetModeBar: React.FC<AlphabetModeBarProps> = React.memo(
  ({ activeSortMode, activeLetter, showPickerButton, onSelectSortMode, onOpenPicker }) => {
    const theme = useSuryoyeTheme();
    const [trackWidth, setTrackWidth] = useState(0);
    const activeIndex = activeSortMode === "az_surayt" ? 1 : 0;
    const pillProgress = useSharedValue(activeIndex);

    useEffect(() => {
      pillProgress.value = withSpring(activeIndex, PILL_SPRING_CONFIG);
    }, [activeIndex, pillProgress]);

    const handleTrackLayout = useCallback((event: LayoutChangeEvent) => {
      const nextWidth = event.nativeEvent.layout.width;
      if (nextWidth > 0) {
        setTrackWidth(nextWidth);
      }
    }, []);

    const segmentWidth = Math.max(0, (trackWidth - TRACK_PADDING * 2) / 2);

    const pillAnimatedStyle = useAnimatedStyle(() => ({
      transform: [{ translateX: pillProgress.value * segmentWidth }],
    }));

    return (
      <Animated.View
        entering={FadeIn.duration(150)}
        exiting={FadeOut.duration(120)}
        style={styles.barWrap}
      >
        <View
          onLayout={handleTrackLayout}
          style={[
            styles.langToggleTrack,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          {segmentWidth > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.slidingPill,
                { width: segmentWidth, backgroundColor: theme.primary },
                pillAnimatedStyle,
              ]}
            />
          )}

          <Pressable
            onPress={() => {
              if (activeSortMode === "az_nl") return;
              Haptics.selectionAsync();
              onSelectSortMode("az_nl");
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: activeSortMode === "az_nl" }}
            style={styles.langBtn}
          >
            <Text
              style={[
                styles.langText,
                { color: activeSortMode === "az_nl" ? "#FFFFFF" : theme.textSecondary },
              ]}
            >
              Nederlands
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              if (activeSortMode === "az_surayt") return;
              Haptics.selectionAsync();
              onSelectSortMode("az_surayt");
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: activeSortMode === "az_surayt" }}
            style={styles.langBtn}
          >
            <Text
              style={[
                styles.langText,
                { color: activeSortMode === "az_surayt" ? "#FFFFFF" : theme.textSecondary },
              ]}
            >
              Surayt
            </Text>
          </Pressable>
        </View>

        {showPickerButton && (
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              onOpenPicker();
            }}
            accessibilityRole="button"
            accessibilityLabel="Open A-Z letteroverzicht"
            style={({ pressed }) => [
              styles.gridBtn,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
                opacity: pressed ? 0.78 : 1,
                transform: [{ scale: pressed ? 0.96 : 1 }],
              },
            ]}
          >
            <Grid2x2 size={14} color={theme.primary} />
            <Text style={[styles.gridBtnText, { color: theme.primary }]}>
              {activeLetter ?? "A-Z"}
            </Text>
          </Pressable>
        )}
      </Animated.View>
    );
  }
);

AlphabetModeBar.displayName = "AlphabetModeBar";

const styles = StyleSheet.create({
  barWrap: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 6,
    gap: 8,
  },
  langToggleTrack: {
    flex: 1,
    flexDirection: "row",
    position: "relative",
    padding: TRACK_PADDING,
    borderRadius: 10,
    borderWidth: 1,
  },
  slidingPill: {
    position: "absolute",
    top: TRACK_PADDING,
    left: TRACK_PADDING,
    bottom: TRACK_PADDING,
    borderRadius: 7,
  },
  langBtn: {
    flex: 1,
    height: 30,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  langText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
  },
  gridBtn: {
    height: 36,
    minWidth: 52,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  gridBtnText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
  },
});
