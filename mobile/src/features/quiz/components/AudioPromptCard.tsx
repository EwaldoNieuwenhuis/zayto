import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Turtle, Volume2 } from "lucide-react-native";
import { useSuryoyeTheme } from "../../../theme/colors";

interface AudioPromptCardProps {
  onPlayNormal: () => void;
  onPlaySlow?: () => void;
  examMode?: boolean;
  playsLeft?: number;
}

export const AudioPromptCard: React.FC<AudioPromptCardProps> = ({
  onPlayNormal,
  onPlaySlow,
  examMode = false,
  playsLeft = 2,
}) => {
  const theme = useSuryoyeTheme();
  const disabled = examMode && playsLeft <= 0;

  return (
    <View
      style={[
        styles.stimulusCard,
        { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
      ]}
    >
      <Pressable
        disabled={disabled}
        onPress={onPlayNormal}
        style={({ pressed }) => [
          styles.bigListenBtn,
          {
            backgroundColor: disabled ? theme.surface : theme.primary,
            borderWidth: disabled ? 1 : 0,
            borderColor: theme.border,
            transform: [{ scale: pressed && !disabled ? 0.95 : 1 }],
          },
        ]}
      >
        <Volume2 size={34} color={disabled ? theme.textMuted : "#FFFFFF"} />
      </Pressable>

      {examMode ? (
        <Text
          selectable={false}
          style={[styles.playsLeftText, { color: theme.textMuted }]}
        >
          {playsLeft > 0
            ? `Nog ${playsLeft}x beluisteren`
            : "Maximum aantal keer afgespeeld"}
        </Text>
      ) : (
        onPlaySlow && (
          <Pressable
            onPress={onPlaySlow}
            style={[
              styles.slowPillSmall,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Turtle size={15} color={theme.textSecondary} />
            <Text style={[styles.audioSlowText, { color: theme.textSecondary }]}>
              Langzaam (0.75x)
            </Text>
          </Pressable>
        )
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  stimulusCard: {
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 26,
    paddingHorizontal: 20,
    alignItems: "center",
    marginBottom: 18,
  },
  bigListenBtn: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },
  playsLeftText: {
    fontFamily: "NotoSans-Regular",
    fontSize: 12,
    marginTop: 12,
  },
  slowPillSmall: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    marginTop: 14,
  },
  audioSlowText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 13,
  },
});
