import React, { useState } from "react";
import {
  Pressable,
  StyleProp,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from "react-native";
import * as Haptics from "expo-haptics";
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
  /** Gevocaliseerde West-Syrische (Serto) string (met Zow'e klinkerpunten) */
  serto?: string | null;
  /** Optionele ongevocaliseerde Serto string (zonder Zow'e, voor gevorderde modus) */
  sertoUnvocalized?: string | null;
  /** Latijnse fonetische Surayt-transliteratie (bijv. 'šlomo', 'kṯowo') */
  latin?: string | null;
  /** Enkele string voor automatische RTL/Serto vs. Latijn detectie */
  text?: string | null;
  /** Typografische schaal ('xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'hero') */
  variant?: TypographyVariant;
  /** Subtitel-grootte voor de Latijnse ondertiteling in 'dual' modus */
  subtitleVariant?: TypographyVariant;
  bold?: boolean;
  color?: string;
  subtitleColor?: string;
  align?: "auto" | "left" | "right" | "center";
  /** Overschrijf de globale scriptMode voor specifieke oefeningen */
  forceMode?: ScriptDisplayMode;
  /** Sta toe dat de gebruiker op de tekst tikt om tussen Serto / Dual / Latijn te wisselen */
  interactiveToggle?: boolean;
  /** Strip rauwe woordenboek-annotaties zoals (m.) / (f.) uit de Latijnse regel */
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
  cleanAnnotations = true,
  style,
  containerStyle,
}) => {
  const theme = useSuryoyeTheme();
  const activeMode = forceMode ?? "dual";
  const displayLatin = cleanAnnotations ? cleanLatinDisplay(latin) : latin;

  // Geval 1: Enkele 'text' prop meegegeven -> Automatische Unicode-detectie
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
            textAlign:
              align === "auto" ? (isSyriac ? "right" : "left") : align,
          },
          style,
        ]}
      >
        {isSyriac ? padSertoText(text) : text}
      </Text>
    );
  }

  // Geval 2: Dual-Script (altijd standaard Serto + Latijn)
  const effectiveSerto = cleanAnnotations ? cleanSertoDisplay(serto) : serto;
  const paddedSerto = effectiveSerto ? padSertoText(effectiveSerto) : "";

  const sertoStyle = getSertoTextStyle(variant, bold);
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

    // Standaard: 'dual' (Serto prominent in Regular + rustige Latijnse ondertiteling)
    return (
      <View
        style={[
          {
            maxWidth: "100%",
            alignItems:
              align === "center"
                ? "center"
                : align === "right"
                ? "flex-end"
                : "flex-start",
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
