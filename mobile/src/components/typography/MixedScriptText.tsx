import React from "react";
import { StyleProp, Text, TextStyle } from "react-native";
import {
  containsSyriacScript,
  padSertoText,
  SERTO_FONT_SCALE,
  SURAYT_FONTS,
} from "../../theme/typography";

interface MixedScriptTextProps {
  text: string;
  baseStyle?: StyleProp<TextStyle>;
  sertoStyle?: StyleProp<TextStyle>;
  color?: string;
  fontSize?: number;
  lineHeight?: number;
  bold?: boolean;
  numberOfLines?: number;
}

const SYRIAC_RUN_RE = /([\u0700-\u074F][\u0700-\u074F\u0640\s]*[\u0700-\u074F]|[\u0700-\u074F])/g;

/**
 * Checks whether a string consists predominantly of Syriac script (ignoring punctuation/spaces).
 */
export function isPureSertoText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || !containsSyriacScript(trimmed)) return false;
  return !/[A-Za-z0-9\u00C0-\u024F\u1E00-\u1EFF]/.test(trimmed);
}

/**
 * Renders mixed Dutch/Latin and Western Syriac (Serto) text safely on Android and iOS.
 * Latin/Dutch prose keeps normal LTR flow while inline Syriac runs render in
 * NotoSansSyriacWestern-Regular with thin-space padding (preventing Estrangelo fallback
 * and preventing an entire Dutch sentence from flipping to giant RTL text).
 */
export const MixedScriptText: React.FC<MixedScriptTextProps> = ({
  text,
  baseStyle,
  sertoStyle,
  color,
  fontSize = 13,
  lineHeight = 20,
  bold = false,
  numberOfLines,
}) => {
  const latinFont = bold ? SURAYT_FONTS.latinBold : SURAYT_FONTS.latinRegular;

  if (!containsSyriacScript(text)) {
    return (
      <Text
        numberOfLines={numberOfLines}
        style={[
          { fontFamily: latinFont, fontSize, lineHeight, color, textAlign: "left" },
          baseStyle,
        ]}
      >
        {text}
      </Text>
    );
  }

  const sertoSize = Math.round(fontSize * SERTO_FONT_SCALE);
  const sertoLineHeight = Math.max(lineHeight, Math.round(sertoSize * 1.45));

  if (isPureSertoText(text)) {
    return (
      <Text
        numberOfLines={numberOfLines}
        style={[
          {
            fontFamily: SURAYT_FONTS.sertoRegular,
            fontSize: sertoSize,
            lineHeight: sertoLineHeight,
            paddingHorizontal: 4,
            includeFontPadding: true,
            writingDirection: "rtl",
            textAlign: "right",
            color,
          },
          sertoStyle,
        ]}
      >
        {padSertoText(text)}
      </Text>
    );
  }

  // Split mixed prose into alternating Latin/Dutch and Syriac runs
  const segments = text.split(SYRIAC_RUN_RE).filter((seg) => seg.length > 0);

  return (
    <Text
      numberOfLines={numberOfLines}
      style={[
        {
          fontFamily: latinFont,
          fontSize,
          lineHeight: sertoLineHeight,
          color,
          writingDirection: "ltr",
          textAlign: "left",
        },
        baseStyle,
      ]}
    >
      {segments.map((seg, idx) =>
        containsSyriacScript(seg) ? (
          <Text
            key={idx}
            style={[
              {
                fontFamily: SURAYT_FONTS.sertoRegular,
                fontSize: sertoSize,
                lineHeight: sertoLineHeight,
                includeFontPadding: true,
                color,
              },
              sertoStyle,
            ]}
          >
            {padSertoText(seg)}
          </Text>
        ) : (
          <React.Fragment key={idx}>{seg}</React.Fragment>
        )
      )}
    </Text>
  );
};
