# Serto Typography & Surayt Linguistics

Rendering and evaluating **Western Syriac (Serto)** on Android/iOS requires specialized Unicode normalization, HarfBuzz/Skia layout guards, contextual joining logic, and diacritic-tolerant phonetic matching.

## 1. Unicode Normalization Pipeline (`scraper/processors/unicode_normalizer.py`)

```mermaid
flowchart LR
    Raw["Raw Scraped Serto"] --> Bidi["Strip Bidi Control Marks (U+200E..U+2069)"]
    Bidi --> NFC["Unicode NFC Normalization"]
    NFC --> Zowe["Map East Syriac Vowels to West Zow'e"]
    Zowe --> Reorder["Reorder Combining Marks per Base Letter"]
    Reorder --> Voc["Vocalized Serto (surayt_serto)"]
    Reorder --> Strip["Strip U+0730..U+073F (Keep Seyome U+0308 & Rukkoxo)"]
    Strip --> Unvoc["Unvocalized Serto (surayt_serto_unvocalized)"]
```

**Canonical Combining Mark Order (prevents Android dotted circles):**
1. Syriac Base Letter (`U+0710`–`U+072F`)
2. Seyome plural dots (`U+0308`)
3. Qushshoyo / Rukkoxo diacritics (`U+0740`–`U+074A`)
4. West Syriac Zow'e vowel marks (`U+0730`–`U+073F`)

## 2. Android Serto Rendering & Tile Chunking

### Why Standard `<Text>` Clips Serto on Android
- `NotoSansSyriacWestern-Bold` collapses narrow Serto curves and vowel dots; therefore `getSertoTextStyle()` (`mobile/src/theme/typography.ts`) **always uses `NotoSansSyriacWestern-Regular`** with `SERTO_FONT_SCALE = 1.45` and `SERTO_LINE_HEIGHT_SCALE = 1.55`.
- Cursive Syriac swashes and combining marks have negative horizontal sidebearings that extend past the glyph advance width. Android `StaticLayout` / Skia clips `<Text>` to its own measured width even when the parent container has padding.
- **Fix:** `padSertoText()` wraps rendered Serto strings in Unicode Thin Spaces (`\u2009`) and `getSertoTextStyle()` adds `paddingHorizontal: 6` + `includeFontPadding: true` directly on `<Text>`.
- **No Estrangelo Fallback:** Never interpolate Serto strings inside a Latin `NotoSans` `<Text>`. Always render inline Serto inside a nested `<Text>` with `fontFamily: "NotoSansSyriacWestern-Regular"`.

### Contextual Tile Chunking (`mobile/src/engine/suraytLinguistics.ts`)

```mermaid
flowchart TD
    Input["word.suraytSerto"] --> Clean["cleanSertoDisplay(): strip (ܐܬܹ) & kashida"]
    Clean --> Split["splitSertoGraphemes(): group base + combining marks"]
    Split --> Check{"Grapheme count <= 4?"}
    Check -->|Yes| Single["1-letter contextual tiles via ZWJ (U+200D)"]
    Check -->|No| Chunks["2-3 letter connected syllable chunks (e.g. 5->2+3, 7->2+2+3)"]
    Single --> Join["Respect SYRIAC_RIGHT_JOIN_ONLY (Alaph, Dalath, He, Waw, Zain, Sadhe, Rish, Taw)"]
    Chunks --> Join
    Join --> Pad["padSertoText() + keycap minWidth: 92, minHeight: 80"]
```

## 3. Diacritic-Tolerant Phonetic Typing & Phonological Distractors

- **`evaluatePhoneticTyping(userInput, target)`:** Normalizes diacritics (`š -> s`, `ḥ -> h`, `ṯ -> t`, `ḏ -> d`, `ṭ -> t`, `ṣ -> s`, `ġ -> g`, `č -> c`, `ž -> z`, `ë -> e`) and compares against both `suraytLat` and all space-separated search variants in `suraytLatSearch` (e.g. both `slomo` and `shlomo` match `šlomo` as `"exact"`). A Levenshtein distance of `1` on words with length `>= 4` scores as `"almost"` (accepted as correct with an official-spelling note).
- **`pickPhonologicalDistractors(target, pool, count)`:** Builds a consonant skeleton (stripping vowels and normalizing velars/gutturals) and scores candidates by shared initial/final consonant, low skeleton Levenshtein distance, and similar word length so audio exercises train genuine minimal-pair discrimination.
