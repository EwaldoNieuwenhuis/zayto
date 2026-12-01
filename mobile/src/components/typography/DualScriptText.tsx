import React from "react";
import { StyleProp, Text, TextStyle, View, ViewStyle } from "react-native";
import {
  containsSyriacScript,
  getLatinTextStyle,
  getSertoTextStyle,
  padSertoText,
  TypographyVariant,
} from "../../theme/typography";
import { useSuryoyeTheme } from "../../theme/colors";
import { ScriptDisplayMode } from "../../store/useAppStore";
import { cleanLatinDisplay, cleanSertoDisplay } from "../../engine/suraytLinguistics";

export interface DualScriptTextProps {
  /** Vocalized Western Syriac (Serto) string with Zow'e vowel marks */
  serto?: string | null;
  /** Optional unvocalized Serto string (without Zow'e, for advanced mode) */
  sertoUnvocalized?: string | null;
  /** Latin phonetic Surayt transliteration (e.g., 'šlomo', 'kṯowo') */
  latin?: string | null;
  /** Single string for automatic RTL/Serto vs. Latin detection */
  text?: string | null;
  /** Typography scale ('xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'hero') */
  variant?: TypographyVariant;
  /** Subtitle size for Latin transliteration in 'dual' mode */
  subtitleVariant?: TypographyVariant;
  bold?: boolean;
  color?: string;
  subtitleColor?: string;
  align?: "auto" | "left" | "right" | "center";
  /** Override the global scriptMode for specific exercises */
  forceMode?: ScriptDisplayMode;
  /** Which script renders as the primary heading in 'dual' mode */
  scriptPriority?: "serto_first" | "latin_first";
  /** Allow tapping to toggle between script modes */
  interactiveToggle?: boolean;
  /** Strip raw dictionary annotations like (m.) / (f.) from Latin display */
  cleanAnnotations?: boolean;
  style?: StyleProp<TextStyle>;
  containerStyle?: StyleProp<ViewStyle>;
}

const SUBTITLE_VARIANT_MAP: Record<TypographyVariant, TypographyVariant> = {
  xs: "xs",
  sm: "xs",
  md: "sm",
  lg: "md",
  xl: "md",
  "2xl": "lg",
  hero: "xl",
};

export const DualScriptText: React.FC<DualScriptTextProps> = ({
  serto,
  sertoUnvocalized,
  latin,
  text,
  variant = "md",
  subtitleVariant,
  bold = false,
  color,
  subtitleColor,
  align = "auto",
  forceMode,
  scriptPriority = "serto_first",
  cleanAnnotations = true,
  style,
  containerStyle,
}) => {
  const theme = useSuryoyeTheme();
  const activeMode = forceMode ?? "dual";
  const displayLatin = cleanAnnotations ? cleanLatinDisplay(latin) : latin;

  // Case 1: Single 'text' prop -> automatic Unicode script detection
  if (text !== undefined && text !== null && !serto && !latin) {
    const isSyriac = containsSyriacScript(text);
    const baseStyle = isSyriac
      ? getSertoTextStyle(variant, bold)
      : getLatinTextStyle(variant, bold);

    return (
      <Text
        style={[
          baseStyle,
          {
            color: color ?? theme.textPrimary,
            textAlign: align === "auto" ? (isSyriac ? "right" : "left") : align,
          },
          style,
        ]}
      >
        {isSyriac ? padSertoText(text) : text}
      </Text>
    );
  }

  // Case 2: Dual-Script (defaults to Serto + Latin)
  const effectiveSerto = cleanAnnotations ? cleanSertoDisplay(serto) : serto;
  const paddedSerto = effectiveSerto ? padSertoText(effectiveSerto) : "";

  const sertoStyle = getSertoTextStyle(variant, bold);
  const sertoSubVariant = subtitleVariant ?? SUBTITLE_VARIANT_MAP[variant];
  const sertoSubStyle = getSertoTextStyle(sertoSubVariant, false);
  const latPrimaryStyle = getLatinTextStyle(variant, bold);
  const latSubVariant = subtitleVariant ?? SUBTITLE_VARIANT_MAP[variant];
  const latSubStyle = getLatinTextStyle(latSubVariant, false);

  const renderContent = () => {
    if (activeMode === "serto_only" && paddedSerto) {
      return (
        <Text
          style={[
            sertoStyle,
            {
              color: color ?? theme.textPrimary,
              textAlign: align === "auto" ? "right" : align,
            },
            style,
          ]}
        >
          {paddedSerto}
        </Text>
      );
    }

    if (activeMode === "latin_only" && displayLatin) {
      return (
        <Text
          style={[
            latPrimaryStyle,
            {
              color: color ?? theme.textPrimary,
              textAlign: align === "auto" ? "left" : align,
            },
            style,
          ]}
        >
          {displayLatin}
        </Text>
      );
    }

    if (scriptPriority === "latin_first" && displayLatin) {
      return (
        <View
          style={[
            {
              maxWidth: "100%",
              alignItems:
                align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start",
            },
            containerStyle,
          ]}
        >
          <Text
            style={[
              latPrimaryStyle,
              {
                color: color ?? theme.textPrimary,
                textAlign: align === "center" ? "center" : "left",
              },
              style,
            ]}
          >
            {displayLatin}
          </Text>

          {paddedSerto ? (
            <Text
              style={[
                sertoSubStyle,
                {
                  color: subtitleColor ?? theme.textSecondary,
                  marginTop: 2,
                  textAlign: align === "center" ? "center" : "right",
                },
              ]}
            >
              {paddedSerto}
            </Text>
          ) : null}
        </View>
      );
    }

    // Default: 'dual' (prominent Serto in Regular + subtle Latin subtitle)
    return (
      <View
        style={[
          {
            maxWidth: "100%",
            alignItems:
              align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start",
          },
          containerStyle,
        ]}
      >
        {paddedSerto ? (
          <Text
            style={[
              sertoStyle,
              {
                color: color ?? theme.textPrimary,
                textAlign: align === "center" ? "center" : "right",
              },
              style,
            ]}
          >
            {paddedSerto}
          </Text>
        ) : null}

        {displayLatin ? (
          <Text
            style={[
              latSubStyle,
              {
                color: subtitleColor ?? theme.textSecondary,
                marginTop: 2,
                textAlign: align === "center" ? "center" : "left",
              },
            ]}
          >
            {displayLatin}
          </Text>
        ) : null}
      </View>
    );
  };

  return renderContent();
};
