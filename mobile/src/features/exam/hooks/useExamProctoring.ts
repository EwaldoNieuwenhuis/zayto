import { useEffect, useRef, useState } from "react";
import {
  AppState,
  AppStateStatus,
  BackHandler,
  Keyboard,
  useWindowDimensions,
} from "react-native";

interface UseExamProctoringParams {
  active: boolean;
  onReplaceCurrentQuestion: (reasonBanner: string) => void;
  onBackgroundStrike: () => void;
  onConfirmAbort: () => void;
}

/**
 * Manages all anti-cheat proctoring guards during an active exam:
 * - AppState privacy blur-shield + background switch detection
 * - Split-screen detection with 350ms grace window & RN 0.88 Keyboard.metrics()
 * - Android BackHandler lock
 */
export function useExamProctoring({
  active,
  onReplaceCurrentQuestion,
  onBackgroundStrike,
  onConfirmAbort,
}: UseExamProctoringParams) {
  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const initialDimsRef = useRef<{ width: number; height: number } | null>(null);
  const keyboardVisibleRef = useRef(false);
  const splitGraceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const splitReplacedRef = useRef(false);

  const [isPrivacyShielded, setIsPrivacyShielded] = useState(false);
  const [isSplitScreenBlocked, setIsSplitScreenBlocked] = useState(false);

  useEffect(() => {
    const showSub = Keyboard.addListener("keyboardDidShow", () => {
      keyboardVisibleRef.current = true;
      if (splitGraceTimerRef.current) {
        clearTimeout(splitGraceTimerRef.current);
        splitGraceTimerRef.current = null;
      }
    });
    const hideSub = Keyboard.addListener("keyboardDidHide", () => {
      keyboardVisibleRef.current = false;
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    if (!initialDimsRef.current) {
      initialDimsRef.current = { width: winWidth, height: winHeight };
      return;
    }

    const triggerSplitBlock = () => {
      setIsSplitScreenBlocked(true);
      if (!splitReplacedRef.current) {
        splitReplacedRef.current = true;
        onReplaceCurrentQuestion(
          "Split-screen gedetecteerd. De huidige vraag is vervangen."
        );
      }
    };

    const init = initialDimsRef.current;
    const widthChanged = Math.abs(winWidth - init.width) > 40;
    const syncKbHeight = Keyboard.metrics?.()?.height ?? 0;
    const kbOpen = keyboardVisibleRef.current || syncKbHeight > 0;
    const heightShrunkWithoutKeyboard =
      !kbOpen && winHeight < init.height * 0.75;

    if (splitGraceTimerRef.current) {
      clearTimeout(splitGraceTimerRef.current);
      splitGraceTimerRef.current = null;
    }

    if (widthChanged) {
      triggerSplitBlock();
    } else if (heightShrunkWithoutKeyboard) {
      splitGraceTimerRef.current = setTimeout(() => {
        const kbNow =
          keyboardVisibleRef.current || (Keyboard.metrics?.()?.height ?? 0) > 0;
        if (!kbNow) {
          triggerSplitBlock();
        }
      }, 350);
    } else if (isSplitScreenBlocked) {
      setIsSplitScreenBlocked(false);
      splitReplacedRef.current = false;
    }

    return () => {
      if (splitGraceTimerRef.current) {
        clearTimeout(splitGraceTimerRef.current);
        splitGraceTimerRef.current = null;
      }
    };
  }, [
    active,
    winWidth,
    winHeight,
    isSplitScreenBlocked,
    onReplaceCurrentQuestion,
  ]);

  useEffect(() => {
    if (!active) return;
    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === "inactive") {
        setIsPrivacyShielded(true);
      } else if (nextState === "background") {
        setIsPrivacyShielded(true);
        onBackgroundStrike();
      } else if (nextState === "active") {
        setIsPrivacyShielded(false);
      }
    };
    const sub = AppState.addEventListener("change", handleAppStateChange);
    return () => sub.remove();
  }, [active, onBackgroundStrike]);

  useEffect(() => {
    if (!active) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onConfirmAbort();
      return true;
    });
    return () => sub.remove();
  }, [active, onConfirmAbort]);

  return {
    isPrivacyShielded,
    isSplitScreenBlocked,
  };
}
