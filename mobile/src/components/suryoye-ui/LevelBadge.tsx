import React from "react";
import { View } from "react-native";
import Svg, { Circle, Path, Polygon, Rect } from "react-native-svg";
import { LevelTier } from "../../engine/levels";

interface LevelBadgeProps {
  tier: LevelTier;
  size?: number;
}

/**
 * Uniek vector-embleem per Tur Abdin Rang-tier (react-native-svg).
 * Schaalt haarscherp van 26px in de topbar tot 136px in de Level-Up viering.
 */
export const LevelBadge: React.FC<LevelBadgeProps> = ({ tier, size = 32 }) => {
  const renderSymbol = () => {
    switch (tier.emblem) {
      case "olive_branch":
        return (
          <>
            <Path
              d="M32 48 C32 34, 34 24, 44 17"
              stroke={tier.accentColor}
              strokeWidth={2.8}
              strokeLinecap="round"
              fill="none"
            />
            <Path
              d="M32 37 C23 35, 19 29, 22 23 C28 24, 32 29, 32 37 Z"
              fill={tier.accentColor}
            />
            <Path
              d="M35 28 C44 28, 48 22, 46 16 C40 17, 36 22, 35 28 Z"
              fill={tier.accentColor}
            />
            <Path
              d="M32 42 C41 42, 45 37, 44 32 C38 33, 34 37, 32 42 Z"
              fill={tier.secondaryColor}
            />
          </>
        );

      case "scroll_quill":
        return (
          <>
            <Rect
              x={20}
              y={18}
              width={24}
              height={28}
              rx={4}
              fill={tier.accentColor}
            />
            <Path
              d="M25 26 H39 M25 32 H39 M25 38 H34"
              stroke={tier.primaryColor}
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <Path
              d="M38 42 L47 18 C43 19, 39 24, 37 32 Z"
              fill={tier.secondaryColor}
            />
          </>
        );

      case "qantro_arch":
        return (
          <>
            <Path
              d="M18 46 V30 C18 20, 46 20, 46 30 V46"
              stroke={tier.accentColor}
              strokeWidth={4}
              strokeLinecap="round"
              fill="none"
            />
            <Path
              d="M25 46 V33 C25 27, 39 27, 39 33 V46"
              fill={tier.secondaryColor}
              opacity={0.9}
            />
            <Circle cx={32} cy={17} r={3.2} fill={tier.accentColor} />
          </>
        );

      case "calligraphy_star":
        return (
          <>
            <Polygon
              points="32,13 37,25 50,25 40,33 44,46 32,38 20,46 24,33 14,25 27,25"
              fill={tier.secondaryColor}
            />
            <Circle cx={32} cy={31} r={5.5} fill={tier.accentColor} />
          </>
        );

      case "golden_crown":
      default:
        return (
          <>
            <Path
              d="M16 42 L19 22 L28 31 L32 17 L36 31 L45 22 L48 42 Z"
              fill={tier.secondaryColor}
            />
            <Rect
              x={16}
              y={42}
              width={32}
              height={5}
              rx={2.5}
              fill={tier.accentColor}
            />
            <Circle cx={32} cy={15} r={2.8} fill={tier.accentColor} />
            <Circle cx={19} cy={20} r={2.2} fill={tier.accentColor} />
            <Circle cx={45} cy={20} r={2.2} fill={tier.accentColor} />
          </>
        );
    }
  };

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 64 64">
        {/* Buitenste zegelring */}
        <Circle cx={32} cy={32} r={30} fill={tier.primaryColor} />
        <Circle
          cx={32}
          cy={32}
          r={26}
          fill="none"
          stroke={tier.secondaryColor}
          strokeWidth={2.2}
          opacity={0.9}
        />
        {renderSymbol()}
      </Svg>
    </View>
  );
};
