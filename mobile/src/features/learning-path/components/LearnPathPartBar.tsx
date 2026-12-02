import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Check, Lock } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../../theme/colors";
import { SURAYT_FONTS } from "../../../theme/typography";

export interface PartBarSegment {
  partNumber: 1 | 2 | 3;
  titleNl: string;
  progressRatio: number;
  isPassed: boolean;
  isActive: boolean;
  isLocked: boolean;
}

interface LearnPathPartBarProps {
  segments: PartBarSegment[];
  onSelectPart: (partNumber: 1 | 2 | 3) => void;
}

/**
 * Compact 3-segment macro progress bar giving learners constant orientation across
 * Part 1 (Schrift), Part 2 (Basis), and Part 3 (Verdieping), with one-tap navigation.
 */
export const LearnPathPartBar: React.FC<LearnPathPartBarProps> = ({
  segments,
  onSelectPart,
}) => {
  const theme = useSuryoyeTheme();

  return (
    <View style={styles.row} accessibilityRole="tablist">
      {segments.map((segment) => {
        const borderColor = segment.isActive
          ? theme.primary
          : segment.isPassed
            ? theme.olive
            : theme.border;
        const backgroundColor = segment.isActive
          ? theme.primarySoft
          : segment.isPassed
            ? theme.surfaceElevated
            : theme.surface;
        const labelColor = segment.isActive
          ? theme.primary
          : segment.isLocked
            ? theme.textMuted
            : theme.textPrimary;
        const fillColor = segment.isPassed ? theme.olive : theme.primary;
        const fillPercent = Math.round(Math.min(1, Math.max(0, segment.progressRatio)) * 100);

        return (
          <Pressable
            key={segment.partNumber}
            onPress={() => {
              Haptics.selectionAsync();
              onSelectPart(segment.partNumber);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: segment.isActive }}
            accessibilityLabel={`Deel ${segment.partNumber}: ${segment.titleNl}`}
            style={({ pressed }) => [
              styles.segment,
              {
                backgroundColor,
                borderColor,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <View style={styles.segmentTop}>
              <Text style={[styles.partTag, { color: labelColor }]} numberOfLines={1}>
                Deel {segment.partNumber}
              </Text>
              {segment.isPassed ? (
                <View style={[styles.statusBadge, { backgroundColor: theme.olive }]}>
                  <Check size={9} color="#FFFFFF" strokeWidth={3} />
                </View>
              ) : segment.isLocked ? (
                <Lock size={11} color={theme.textMuted} />
              ) : null}
            </View>
            <Text style={[styles.segmentTitle, { color: labelColor }]} numberOfLines={1}>
              {segment.titleNl}
            </Text>
            <View style={[styles.track, { backgroundColor: theme.border }]}>
              <View
                style={[
                  styles.fill,
                  {
                    backgroundColor: fillColor,
                    width: `${fillPercent}%`,
                  },
                ]}
              />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
  },
  segment: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 7,
  },
  segmentTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 4,
  },
  partTag: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  statusBadge: {
    width: 15,
    height: 15,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentTitle: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
    marginTop: 1,
    marginBottom: 6,
  },
  track: {
    height: 3,
    borderRadius: 2,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: 2,
  },
});
