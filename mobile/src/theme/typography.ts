import { TextStyle } from "react-native";

export const SURAYT_FONTS = {
  latinRegular: "NotoSans-Regular",
  latinBold: "NotoSans-Bold",
  sertoRegular: "NotoSansSyriacWestern-Regular",
  sertoBold: "NotoSansSyriacWestern-Bold",
} as const;

export const SERTO_FONT_SCALE = 1.45; // +45% optical scale for open, legible Serto
export const SERTO_LINE_HEIGHT_SCALE = 1.55; // +55% lineHeight so Zow'e vowels never clip or collide

export type TypographyVariant = "xs" | "sm" | "md" | "lg" | "xl" | "2xl" | "hero";

export const BASE_LATIN_SIZES: Record<TypographyVariant, { fontSize: number; lineHeight: number }> =
  {
    xs: { fontSize: 12, lineHeight: 17 },
    sm: { fontSize: 14, lineHeight: 20 },
    md: { fontSize: 16, lineHeight: 23 },
    lg: { fontSize: 19, lineHeight: 27 },
    xl: { fontSize: 22, lineHeight: 31 },
    "2xl": { fontSize: 27, lineHeight: 37 },
    hero: { fontSize: 34, lineHeight: 46 },
  };

const SYRIAC_UNICODE_REGEX = /[\u0700-\u074F]/;
const THIN_SPACE = "\u2009";

/**
 * Wraps Serto text with a Unicode Thin Space on both sides so Android StaticLayout/Skia
 * reserves horizontal pixel width for cursive Serto overhangs and Zow'e marks.
 */
export function padSertoText(text?: string | null): string {
  if (!text) return "";
  const trimmed = text.trim();
  if (!trimmed) return "";
  return `${THIN_SPACE}${trimmed}${THIN_SPACE}`;
}

/**
 * Detects whether a string contains Western Syriac (Serto) Unicode characters.
 */
export function containsSyriacScript(text?: string | null): boolean {
  if (!text) return false;
  return SYRIAC_UNICODE_REGEX.test(text);
}

/**
 * Generates the Android-safe TextStyle for Western Syriac (Serto) script
 * with +45% fontSize, +55% lineHeight, and safe horizontal padding.
 */
export function getSertoTextStyle(variant: TypographyVariant = "md", _bold = false): TextStyle {
  const base = BASE_LATIN_SIZES[variant];
  const scaledFontSize = Math.round(base.fontSize * SERTO_FONT_SCALE);
  const scaledLineHeight = Math.round(scaledFontSize * SERTO_LINE_HEIGHT_SCALE);

  // Always use NotoSansSyriacWestern-Regular: Bold collapses fine Serto loops and Zow'e dots
  return {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: scaledFontSize,
    lineHeight: scaledLineHeight,
    writingDirection: "rtl",
    includeFontPadding: true,
    paddingTop: 4,
    paddingBottom: 4,
    paddingHorizontal: 6,
  };
}

/**
 * Generates the TextStyle for Latin Surayt transliteration (including š, ḥ, ṭ, ṣ, ḏ, ṯ).
 */
export function getLatinTextStyle(variant: TypographyVariant = "md", bold = false): TextStyle {
  const base = BASE_LATIN_SIZES[variant];
  return {
    fontFamily: bold ? SURAYT_FONTS.latinBold : SURAYT_FONTS.latinRegular,
    fontSize: base.fontSize,
    lineHeight: base.lineHeight,
    writingDirection: "ltr",
  };
}
