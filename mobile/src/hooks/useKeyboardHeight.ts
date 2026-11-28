import { useEffect, useState } from "react";
import { Keyboard, KeyboardEvent, Platform } from "react-native";
import { Easing, useSharedValue, withTiming } from "react-native-reanimated";

/**
 * Cross-platform keyboard height hook die op zowel iOS (keyboardWillShow)
 * als Android 15+ edge-to-edge (keyboardDidShow) een vloeiende Reanimated
 * SharedValue én React state levert.
 */
export function useKeyboardHeight() {
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const keyboardHeightSv = useSharedValue(0);

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const onShow = (e: KeyboardEvent) => {
      const h = Math.max(0, Math.round(e.endCoordinates?.height ?? 0));
      setKeyboardHeight(h);
      keyboardHeightSv.value = withTiming(h, {
        duration: Platform.OS === "ios" ? Math.min(260, e.duration || 220) : 180,
        easing: Easing.out(Easing.cubic),
      });
    };

    const onHide = (e?: KeyboardEvent) => {
      setKeyboardHeight(0);
      keyboardHeightSv.value = withTiming(0, {
        duration: Platform.OS === "ios" ? Math.min(240, e?.duration || 200) : 160,
        easing: Easing.out(Easing.cubic),
      });
    };

    const showSub = Keyboard.addListener(showEvent, onShow);
    const hideSub = Keyboard.addListener(hideEvent, onHide);

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [keyboardHeightSv]);

  return {
    keyboardHeight,
    isKeyboardVisible: keyboardHeight > 0,
    keyboardHeightSv,
  };
}
