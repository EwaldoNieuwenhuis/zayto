import re
import unicodedata
from typing import Dict, Tuple

# Syriac Unicode ranges for vowel marks (Zow'e) and diacritics
# U+0730 to U+073F are Syriac vowels (Ptoho, Zqofo, Rboso, Hboso, 'Soso)
SYRIAC_VOWEL_RANGE = re.compile(r"[\u0730-\u073F]")

# Qushshoyo (hard), Rukkoxo (soft), Majliyana, Marhetana, etc. (U+0740 - U+074A)
SYRIAC_DIACRITICS_RANGE = re.compile(r"[\u0740-\u074A]")

# Invisible directional markers that can break HarfBuzz letter joining
DIRECTIONAL_ARTIFACTS = re.compile(r"[\u200E\u200F\u202A-\u202E\u2066-\u2069]")

# Mapping from legacy/decomposed sequences to canonical Šlomo Surayt orthography
LATIN_SURAYT_REPLACEMENTS: Dict[str, str] = {
    "s\u030c": "š",
    "S\u030c": "Š",
    "c\u030c": "č",
    "C\u030c": "Č",
    "g\u0307": "ġ",
    "G\u0307": "Ġ",
    "h\u0323": "ḥ",
    "H\u0323": "Ḥ",
    "t\u0323": "ṭ",
    "T\u0323": "Ṭ",
    "s\u0323": "ṣ",
    "S\u0323": "Ṣ",
    "d\u0331": "ḏ",
    "D\u0331": "Ḏ",
    "t\u0331": "ṯ",
    "T\u0331": "Ṯ",
    "z\u030c": "ž",
    "Z\u030c": "Ž",
    "ʕ": "ʻ",      # Standardize Ayin to modifier letter turned comma (U+02BB)
    "ʿ": "ʻ",
    "’": "'",
}

# Mapping from East Syriac/generic vowels to authentic West Syriac (Serto/Greek) Zow'e
EAST_TO_WEST_ZOWE: Dict[str, str] = {
    "\u0732": "\u0730",  # Pthaha dotted -> Ptoho above (ܰ)
    "\u0735": "\u0733",  # Zqapha dotted -> Zqofo above (ܳ)
    "\u0738": "\u0736",  # Rbasa dotted  -> Rboso above (ܶ)
    "\u073C": "\u0739",  # Hbasa-Esasa   -> Hboso above (ܺ)
    "\u073F": "\u073C",  # Rwaha         -> 'Soso above (ܽ)
}


class SuraytUnicodeNormalizer:
    """Normalizes both Latin Surayt transliterations and Western Syriac (Serto) script."""

    @staticmethod
    def normalize_latin(text: str) -> str:
        if not text:
            return ""
        # Step 1: NFD to inspect decomposed sequences, then apply custom mapping
        decomposed = unicodedata.normalize("NFD", text.strip())
        for old, new in LATIN_SURAYT_REPLACEMENTS.items():
            decomposed = decomposed.replace(old, new)

        # Step 2: Recompose to NFC for compact storage and crisp rendering in Noto Sans
        normalized = unicodedata.normalize("NFC", decomposed)
        # Collapse repeated whitespace
        return re.sub(r"\s+", " ", normalized)

    @staticmethod
    def normalize_serto(text: str) -> Tuple[str, str]:
        """
        Returns a tuple of:
        1. Fully vocalized Serto (with Zow'e and Rukkoxo/Qushshoyo)
        2. Unvocalized Serto (consonants and Seyome plural dots only)
        """
        if not text:
            return "", ""

        # Strip hidden bidi control characters
        cleaned = DIRECTIONAL_ARTIFACTS.sub("", text.strip())
        cleaned = unicodedata.normalize("NFC", cleaned)

        # Convert any East Syriac vowels to West Syriac Zow'e
        for east_vowel, west_vowel in EAST_TO_WEST_ZOWE.items():
            cleaned = cleaned.replace(east_vowel, west_vowel)

        # Reorder combining marks per base letter so HarfBuzz on Android avoids dotted circles:
        # Order: Base letter -> Seyome (\u0308) -> Qushshoyo/Rukkoxo (\u0741/\u0742) -> Zow'e (\u0730-\u073F)
        vocalized = SuraytUnicodeNormalizer._reorder_syriac_marks(cleaned)

        # Generate unvocalized form by stripping vowels (Zow'e) only;
        # Seyome (\u0308) and Rukkoxo/Qushshoyo are preserved for grammatical precision
        unvocalized = SYRIAC_VOWEL_RANGE.sub("", vocalized)

        return vocalized, unvocalized

    @staticmethod
    def _reorder_syriac_marks(text: str) -> str:
        result = []
        cluster_marks = []

        def flush_marks():
            if not cluster_marks:
                return
            # Sort priority: Seyome (1) -> Diacritics/Rukkoxo (2) -> Vowels/Zow'e (3) -> Other (4)
            def mark_priority(char: str) -> int:
                code = ord(char)
                if code == 0x0308:
                    return 1
                if 0x0740 <= code <= 0x074A:
                    return 2
                if 0x0730 <= code <= 0x073F:
                    return 3
                return 4

            cluster_marks.sort(key=mark_priority)
            result.extend(cluster_marks)
            cluster_marks.clear()

        for char in text:
            if unicodedata.category(char).startswith("M"):
                cluster_marks.append(char)
            else:
                flush_marks()
                result.append(char)
        flush_marks()
        return "".join(result)

