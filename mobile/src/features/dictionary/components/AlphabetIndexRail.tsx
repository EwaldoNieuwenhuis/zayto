import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  GestureResponderEvent,
  LayoutChangeEvent,
  PanResponder,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../../theme/colors";
import { SURAYT_FONTS } from "../../../theme/typography";
import {
  type AlphabetIndexEntry,
  resolveAlphabetIndexFromY,
} from "../dictionaryModel";

export { resolveAlphabetIndexFromY };

const RAIL_PADDING_VERTICAL = 6;
const CALLOUT_SIZE = 54;

interface AlphabetIndexRailProps {
  items: AlphabetIndexEntry[];
  activeLetter: string | null;
  onSelectEntry: (entry: AlphabetIndexEntry) => void;
}

/**
 * Continuous right-edge A-Z scrub rail with a safe edge margin, wide touch
 * target, Reanimated floating letter callout bubble, and active-letter highlight.
 */
export const AlphabetIndexRail: React.FC<AlphabetIndexRailProps> = React.memo(
  ({ items, activeLetter, onSelectEntry }) => {
    const theme = useSuryoyeTheme();
    const railRef = useRef<React.ComponentRef<typeof View>>(null);
    const railMetricsRef = useRef({ pageY: 0, height: 0 });
    const itemsRef = useRef(items);
    itemsRef.current = items;
    const onSelectRef = useRef(onSelectEntry);
    onSelectRef.current = onSelectEntry;

    const lastIndexRef = useRef<number>(-1);
    const [dragIndex, setDragIndex] = useState<number | null>(null);
    const [lastDraggedEntry, setLastDraggedEntry] = useState<AlphabetIndexEntry | null>(null);

    const calloutOpacity = useSharedValue(0);
    const calloutScale = useSharedValue(0.72);
    const calloutY = useSharedValue(0);

    const measureRailWindowY = useCallback(() => {
      railRef.current?.measureInWindow((_x, y, _w, h) => {
        if (h > 0) {
          railMetricsRef.current = { pageY: y, height: h };
        }
      });
    }, []);

    const handleLayout = useCallback(
      (event: LayoutChangeEvent) => {
        const { height } = event.nativeEvent.layout;
        if (height > 0) {
          railMetricsRef.current.height = height;
        }
        measureRailWindowY();
      },
      [measureRailWindowY]
    );

    const selectFromEvent = useCallback(
      (evt: GestureResponderEvent, isInitialGrant: boolean) => {
        const currentItems = itemsRef.current;
        const { pageY, height } = railMetricsRef.current;
        if (currentItems.length === 0 || height <= 0) return;

        const touchPageY = evt.nativeEvent.pageY;
        const relativeY = pageY > 0 ? touchPageY - pageY : evt.nativeEvent.locationY;
        const nextIdx = resolveAlphabetIndexFromY(
          relativeY,
          height,
          currentItems.length,
          RAIL_PADDING_VERTICAL
        );
        if (nextIdx < 0) return;

        const targetTop = Math.max(
          6,
          Math.min(
            height - CALLOUT_SIZE - 6,
            RAIL_PADDING_VERTICAL +
              ((nextIdx + 0.5) / currentItems.length) *
                Math.max(1, height - RAIL_PADDING_VERTICAL * 2) -
              CALLOUT_SIZE / 2
          )
        );

        calloutY.value = isInitialGrant
          ? targetTop
          : withTiming(targetTop, { duration: 45, easing: Easing.out(Easing.quad) });

        if (isInitialGrant) {
          calloutOpacity.value = withTiming(1, { duration: 90 });
          calloutScale.value = withSpring(1, { damping: 20, stiffness: 360, mass: 0.6 });
        }

        if (nextIdx !== lastIndexRef.current) {
          lastIndexRef.current = nextIdx;
          const entry = currentItems[nextIdx];
          setDragIndex(nextIdx);
          setLastDraggedEntry(entry);
          Haptics.selectionAsync();
          onSelectRef.current(entry);
        }
      },
      [calloutOpacity, calloutScale, calloutY]
    );

    const finishDrag = useCallback(() => {
      lastIndexRef.current = -1;
      setDragIndex(null);
      calloutOpacity.value = withTiming(0, { duration: 120, easing: Easing.out(Easing.quad) });
      calloutScale.value = withTiming(0.75, { duration: 120, easing: Easing.out(Easing.quad) });
    }, [calloutOpacity, calloutScale]);

    const panResponder = useMemo(
      () =>
        PanResponder.create({
          onStartShouldSetPanResponder: () => true,
          onMoveShouldSetPanResponder: () => true,
          onPanResponderTerminationRequest: () => false,
          onPanResponderGrant: (evt) => {
            measureRailWindowY();
            selectFromEvent(evt, true);
          },
          onPanResponderMove: (evt) => {
            selectFromEvent(evt, false);
          },
          onPanResponderRelease: finishDrag,
          onPanResponderTerminate: finishDrag,
        }),
      [measureRailWindowY, selectFromEvent, finishDrag]
    );

    const calloutAnimatedStyle = useAnimatedStyle(() => ({
      opacity: calloutOpacity.value,
      transform: [{ translateY: calloutY.value }, { scale: calloutScale.value }],
    }));

    if (items.length <= 1) return null;

    return (
      <Animated.View
        entering={FadeIn.duration(150)}
        exiting={FadeOut.duration(120)}
        style={styles.anchorWrap}
        pointerEvents="box-none"
      >
        {lastDraggedEntry && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.callout,
              {
                backgroundColor: theme.primary,
                borderColor: theme.surfaceElevated,
              },
              calloutAnimatedStyle,
            ]}
          >
            <Text style={styles.calloutLetter} numberOfLines={1}>
              {lastDraggedEntry.letter}
            </Text>
            <Text style={styles.calloutCount} numberOfLines={1}>
              {lastDraggedEntry.count}
            </Text>
          </Animated.View>
        )}

        <View
          ref={railRef}
          onLayout={handleLayout}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Alfabetische snelbalk. Sleep verticaal om naar een letter te springen."
          style={styles.touchTarget}
          {...panResponder.panHandlers}
        >
          <View
            pointerEvents="none"
            style={[
              styles.visualPill,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: dragIndex !== null ? theme.primary : theme.border,
              },
            ]}
          >
            {items.map((item, idx) => {
              const isSelected =
                dragIndex !== null ? dragIndex === idx : activeLetter === item.letter;
              return (
                <View
                  key={item.letter}
                  style={[
                    styles.letterSlot,
                    isSelected && [styles.letterSlotActive, { backgroundColor: theme.primary }],
                  ]}
                >
                  <Text
                    style={[
                      styles.letterText,
                      { color: isSelected ? "#FFFFFF" : theme.primary },
                    ]}
                  >
                    {item.letter}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      </Animated.View>
    );
  }
);

AlphabetIndexRail.displayName = "AlphabetIndexRail";

const styles = StyleSheet.create({
  anchorWrap: {
    position: "absolute",
    right: 6,
    top: 8,
    bottom: 8,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  touchTarget: {
    width: 36,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: RAIL_PADDING_VERTICAL,
  },
  visualPill: {
    width: 24,
    height: "100%",
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "space-evenly",
    paddingVertical: 4,
  },
  letterSlot: {
    width: 18,
    height: 16,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  letterSlotActive: {
    width: 18,
    height: 16,
    borderRadius: 9,
  },
  letterText: {
    fontSize: 10,
    lineHeight: 12,
    fontFamily: SURAYT_FONTS.latinBold,
  },
  callout: {
    position: "absolute",
    top: 0,
    right: 46,
    width: CALLOUT_SIZE,
    height: CALLOUT_SIZE,
    borderRadius: CALLOUT_SIZE / 2,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.22,
    shadowRadius: 6,
    elevation: 6,
  },
  calloutLetter: {
    color: "#FFFFFF",
    fontSize: 22,
    lineHeight: 24,
    fontFamily: SURAYT_FONTS.latinBold,
  },
  calloutCount: {
    color: "rgba(255,255,255,0.88)",
    fontSize: 10,
    lineHeight: 12,
    fontFamily: SURAYT_FONTS.latinBold,
  },
});
