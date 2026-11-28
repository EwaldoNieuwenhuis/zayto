import { TextStyle } from "react-native";

export const SURAYT_FONTS = {
  latinRegular: "NotoSans-Regular",
  latinBold: "NotoSans-Bold",
  sertoRegular: "NotoSansSyriacWestern-Regular",
  sertoBold: "NotoSansSyriacWestern-Bold",
} as const;

export const SERTO_FONT_SCALE = 1.45;       // +45% optische schaal voor open, leesbaar Serto
export const SERTO_LINE_HEIGHT_SCALE = 1.55; // +55% lineHeight zodat Zow'e-klinkers nooit clippen of botsen

export type TypographyVariant = "xs" | "sm" | "md" | "lg" | "xl" | "2xl" | "hero";

export const BASE_LATIN_SIZES: Record<TypographyVariant, { fontSize: number; lineHeight: number }> = {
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
 * Voegt aan beide zijden een Unicode Thin Space toe zodat Android StaticLayout/Skia
 * voldoende horizontale pixelbreedte reserveert voor cursieve Serto-uiteinden en Zow'e.
 */
export function padSertoText(text?: string | null): string {
  if (!text) return "";
  const trimmed = text.trim();
  if (!trimmed) return "";
  return `${THIN_SPACE}${trimmed}${THIN_SPACE}`;
}

/**
 * Detecteert of een string West-Syrische (Serto) Unicode-karakters bevat.
 */
export function containsSyriacScript(text?: string | null): boolean {
  if (!text) return false;
  return SYRIAC_UNICODE_REGEX.test(text);
}

/**
 * Genereert de exacte Android-veilige TextStyle voor West-Syrisch (Serto) schrift
 * met 45% grotere fontSize, 55% verhoogde lineHeight en veilige horizontale padding.
 */
export function getSertoTextStyle(
  variant: TypographyVariant = "md",
  _bold = false
): TextStyle {
  const base = BASE_LATIN_SIZES[variant];
  const scaledFontSize = Math.round(base.fontSize * SERTO_FONT_SCALE);
  const scaledLineHeight = Math.round(scaledFontSize * SERTO_LINE_HEIGHT_SCALE);

  // Altijd NotoSansSyriacWestern-Regular gebruiken: Bold slaat fijne Serto-bogen en Zow'e dicht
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
 * Genereert de TextStyle voor Latijnse Surayt-transliteratie (inclusief š, ḥ, ṭ, ṣ, ḏ, ṯ).
 */
export function getLatinTextStyle(
  variant: TypographyVariant = "md",
  bold = false
): TextStyle {
  const base = BASE_LATIN_SIZES[variant];
  return {
    fontFamily: bold ? SURAYT_FONTS.latinBold : SURAYT_FONTS.latinRegular,
    fontSize: base.fontSize,
    lineHeight: base.lineHeight,
    writingDirection: "ltr",
  };
}
