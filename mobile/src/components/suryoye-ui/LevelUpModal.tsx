import React, { useEffect } from "react";
import { Dimensions, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Polygon } from "react-native-svg";
import * as Haptics from "expo-haptics";
import { useAppStore } from "../../store/useAppStore";
import { LevelBadge } from "./LevelBadge";
import { padSertoText } from "../../theme/typography";

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get("window");

const CONFETTI_COLORS = [
  "#D4AF37",
  "#F2C94C",
  "#8C1D24",
  "#4A5D4E",
  "#FAF6F0",
  "#E09F3E",
];

const CONFETTI_SEEDS = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: ((i * 53 + 17) % 92) * (SCREEN_W / 100),
  size: 7 + (i % 4) * 3,
  delay: (i % 6) * 140,
  duration: 2100 + (i % 5) * 320,
  drift: (i % 2 === 0 ? 1 : -1) * (18 + (i % 4) * 12),
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
}));

const ConfettiPiece: React.FC<{
  seed: (typeof CONFETTI_SEEDS)[number];
  active: boolean;
}> = ({ seed, active }) => {
  const y = useSharedValue(-40);
  const rot = useSharedValue(0);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (!active) return;
    y.value = -40;
    rot.value = 0;
    opacity.value = 0;

    opacity.value = withDelay(seed.delay, withTiming(1, { duration: 180 }));
    y.value = withDelay(
      seed.delay,
      withRepeat(
        withTiming(SCREEN_H + 40, {
          duration: seed.duration,
          easing: Easing.out(Easing.quad),
        }),
        -1,
        false
      )
    );
    rot.value = withDelay(
      seed.delay,
      withRepeat(
        withTiming(360, { duration: 1500, easing: Easing.linear }),
        -1,
        false
      )
    );
  }, [active]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { translateY: y.value },
      { translateX: seed.drift * Math.sin((rot.value * Math.PI) / 180) },
      { rotate: `${rot.value}deg` },
    ],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          top: 0,
          left: seed.left,
          width: seed.size,
          height: seed.size * 1.5,
          borderRadius: 2,
          backgroundColor: seed.color,
        },
        animStyle,
      ]}
    />
  );
};

export const LevelUpModal: React.FC = () => {
  const pendingLevelUp = useAppStore((s) => s.pendingLevelUp);
  const showLevelUpModal = useAppStore((s) => s.showLevelUpModal);
  const dismissLevelUp = useAppStore((s) => s.dismissLevelUp);

  const visible = Boolean(pendingLevelUp && showLevelUpModal);

  const badgeScale = useSharedValue(0.2);
  const raysRotation = useSharedValue(0);
  const contentOpacity = useSharedValue(0);
  const contentTranslateY = useSharedValue(24);

  useEffect(() => {
    if (!visible) return;

    // 3-staps haptisch vieringspatroon
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const h1 = setTimeout(
      () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
      180
    );
    const h2 = setTimeout(
      () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy),
      340
    );

    badgeScale.value = 0.2;
    contentOpacity.value = 0;
    contentTranslateY.value = 24;
    raysRotation.value = 0;

    badgeScale.value = withSequence(
      withSpring(1.12, { damping: 10, stiffness: 180 }),
      withSpring(1.0, { damping: 14, stiffness: 200 })
    );

    contentOpacity.value = withDelay(220, withTiming(1, { duration: 360 }));
    contentTranslateY.value = withDelay(
      220,
      withSpring(0, { damping: 16, stiffness: 160 })
    );

    raysRotation.value = withRepeat(
      withTiming(360, { duration: 14000, easing: Easing.linear }),
      -1,
      false
    );

    return () => {
      clearTimeout(h1);
      clearTimeout(h2);
    };
  }, [visible]);

  const badgeAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: badgeScale.value }],
  }));

  const raysAnimStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${raysRotation.value}deg` }],
  }));

  const textAnimStyle = useAnimatedStyle(() => ({
    opacity: contentOpacity.value,
    transform: [{ translateY: contentTranslateY.value }],
  }));

  if (!visible || !pendingLevelUp) {
    return null;
  }

  const { toLevel, tier } = pendingLevelUp;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={dismissLevelUp}
    >
      <View style={styles.backdrop}>
        {/* Vallende confetti-deeltjes */}
        {CONFETTI_SEEDS.map((seed) => (
          <ConfettiPiece key={seed.id} seed={seed} active={visible} />
        ))}

        <View style={styles.centerContent}>
          {/* Roterende gouden zonnestralen + Embleem */}
          <View style={styles.emblemStage}>
            <Animated.View style={[styles.raysWrap, raysAnimStyle]}>
              <Svg width={260} height={260} viewBox="0 0 260 260">
                {Array.from({ length: 12 }).map((_, idx) => {
                  const angle = (idx * 30 * Math.PI) / 180;
                  const a1 = angle - 0.08;
                  const a2 = angle + 0.08;
                  const x1 = 130 + Math.cos(a1) * 126;
                  const y1 = 130 + Math.sin(a1) * 126;
                  const x2 = 130 + Math.cos(a2) * 126;
                  const y2 = 130 + Math.sin(a2) * 126;
                  return (
                    <Polygon
                      key={idx}
                      points={`130,130 ${x1},${y1} ${x2},${y2}`}
                      fill={tier.secondaryColor}
                      opacity={0.18}
                    />
                  );
                })}
              </Svg>
            </Animated.View>

            <Animated.View style={badgeAnimStyle}>
              <LevelBadge tier={tier} size={132} />
            </Animated.View>
          </View>

          <Animated.View style={[styles.textBlock, textAnimStyle]}>
            <Text style={[styles.kicker, { color: tier.secondaryColor }]}>
              NIEUW LEVEL BEHAALD
            </Text>
            <Text style={styles.levelHeading}>Level {toLevel}</Text>

            <Text style={styles.sertoTitle}>
              {padSertoText(tier.titleSuraytSerto)}
            </Text>
            <Text style={styles.rankSub}>
              {tier.titleSuraytLat} · {tier.titleNl}
            </Text>

            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                dismissLevelUp();
              }}
              style={({ pressed }) => [
                styles.continueBtn,
                {
                  backgroundColor: tier.secondaryColor,
                  opacity: pressed ? 0.9 : 1,
                  transform: [{ scale: pressed ? 0.97 : 1 }],
                },
              ]}
            >
              <Text style={styles.continueText}>Doorgaan</Text>
            </Pressable>
          </Animated.View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(18, 14, 12, 0.93)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  centerContent: {
    width: "100%",
    maxWidth: 420,
    alignItems: "center",
  },
  emblemStage: {
    width: 260,
    height: 240,
    alignItems: "center",
    justifyContent: "center",
  },
  raysWrap: {
    position: "absolute",
    width: 260,
    height: 260,
    alignItems: "center",
    justifyContent: "center",
  },
  textBlock: {
    width: "100%",
    alignItems: "center",
    marginTop: 4,
  },
  kicker: {
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
    letterSpacing: 2,
    marginBottom: 6,
  },
  levelHeading: {
    fontFamily: "NotoSans-Bold",
    fontSize: 38,
    color: "#FFFFFF",
    marginBottom: 10,
  },
  sertoTitle: {
    fontFamily: "NotoSansSyriacWestern-Regular",
    fontSize: 32,
    lineHeight: 50,
    color: "#F5EFE6",
    writingDirection: "rtl",
    includeFontPadding: true,
    paddingHorizontal: 10,
  },
  rankSub: {
    fontFamily: "NotoSans-Bold",
    fontSize: 16,
    color: "rgba(245, 239, 230, 0.78)",
    marginTop: 4,
    marginBottom: 34,
  },
  continueBtn: {
    width: "100%",
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: "center",
  },
  continueText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 16,
    color: "#1C1815",
  },
});
