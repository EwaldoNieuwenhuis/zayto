import {
  AlphabetExampleItem,
  AlphabetLetterItem,
  AlphabetVowelItem,
  ScriptLessonProgressEntry,
} from "../../../core/db/repositories";
import { WordRow } from "../../../db/schema";
import { formatVowelCarrierSerto } from "../engine/alphabetQuiz";
import {
  CONTRAST_TWIN_BY_ORDER,
  ContrastTwinHint,
  PHONETIC_MIRROR_BY_ORDER,
  SCRIPT_LESSONS,
  SCRIPT_PASS_THRESHOLD_PCT,
} from "../engine/scriptCurriculum";

export type AlphabetLetterFilter = "base" | "variants" | "right_only" | "all";
export type AlphabetSortOrder = "syriac" | "latin";

export interface LetterJoiningFormCard {
  key: "isolated" | "initial" | "medial" | "final" | "isolated_initial" | "medial_final";
  labelNl: string;
  stepNumber: number;
  glyphSerto: string;
  contextSerto: string;
  contextCaptionNl: string;
  breaksAfter: boolean;
}

export interface LetterJoiningModel {
  isRightOnly: boolean;
  introExplanationNl: string;
  ruleSummaryNl: string;
  cards: LetterJoiningFormCard[];
}

export interface CardAudioTarget {
  itemKey: string;
  audioUrl: string | null;
  audioAltUrl: string | null;
  buttonLabelNl: string;
  accessibilityLabelNl: string;
  isExampleWord: boolean;
  exampleWordLat: string | null;
}

export interface SuraytVowelCardModel {
  id: string;
  nameLat: string;
  plainSoundNl: string;
  shortLabelNl: string;
  displayCarrierSerto: string;
  positionLabelNl: string;
  groupKey: "above" | "below" | "letter";
  audioExample: AlphabetExampleItem | null;
}

export interface SuraytVowelGroup {
  key: "above" | "below" | "letter";
  titleNl: string;
  subtitleNl: string;
  items: SuraytVowelCardModel[];
}

export interface ClassicalVowelCardModel {
  id: string;
  nameLat: string;
  latinValue: string;
  displayCarrierSerto: string;
}

export interface PhoneticVowelGroupModel {
  id: string;
  titleNl: string;
  subtitleNl: string;
  examples: AlphabetExampleItem[];
}

export interface VowelHubModel {
  suraytVowelCount: number;
  suraytGroups: SuraytVowelGroup[];
  classicalVowels: ClassicalVowelCardModel[];
  phoneticGroups: PhoneticVowelGroupModel[];
}

const ZWJ = "\u200D";

export const JOINING_CONCEPT_EXPLANATION_NL =
  "In Serto zitten letters aan elkaar vast. Daardoor verandert de vorm per plek in het woord.";

export const BASE_TO_VARIANT_ORDERS: Record<number, number[]> = {
  2: [3],
  4: [5, 6],
  7: [8],
  11: [12],
  16: [17],
  23: [24],
  28: [29],
  30: [31],
};

export const VARIANT_ORDER_SET = new Set<number>(Object.values(BASE_TO_VARIANT_ORDERS).flat());

export const VARIANT_TO_BASE_ORDER: Record<number, number> = Object.entries(
  BASE_TO_VARIANT_ORDERS
).reduce<Record<number, number>>((acc, [baseStr, variantList]) => {
  const baseOrder = Number(baseStr);
  for (const variantOrder of variantList) {
    acc[variantOrder] = baseOrder;
  }
  return acc;
}, {});

/**
 * Dictionary word IDs from surayt.db used to enrich base/variant letters
 * whose scraped examples_json is empty (Olaf, Bet, Fe hard: p).
 */
export const LETTER_ENRICHMENT_WORD_IDS: Record<number, string[]> = {
  1: ["w_u01_io_5e474d", "w_u02_arnuwo_a75b86"], // Olaf: ido (hand), Arnuwo (konijn)
  2: ["w_u01_bayto_b09966", "w_u02_bar_37b51d"], // Bet: bayto (huis), bar (bar)
  24: ["w_u01_plan_5fc251", "w_u11_panron_a9ed22"], // Fe (hard: p): plan, pantron
};

export const ALL_ENRICHMENT_WORD_IDS: string[] = Array.from(
  new Set(Object.values(LETTER_ENRICHMENT_WORD_IDS).flat())
);

const FALLBACK_PRONUNCIATION_NOTE_BY_ORDER: Partial<Record<number, string>> = {
  1: "Olaf is een klinkerdrager: de letter zelf heeft geen vaste medeklinkerklank, maar neemt de klank aan van het klinkerteken dat erop staat.",
  2: "Harde b-klank zoals in het Nederlandse 'boek'. Met een puntje eronder wordt dit de zachte v-klank.",
  4: "Harde g-klank zoals in het Engelse 'goal'. Met een puntje eronder wordt dit de zachte g.",
  7: "Harde d-klank zoals in het Nederlandse 'dag'. Met een puntje eronder wordt dit de Engelse 'th' zoals in 'this'.",
  9: "H-klank zoals in het Nederlandse 'huis'.",
  10: "W-klank zoals in het Nederlandse 'water'. Wordt in modern Surayt ook gebruikt als klinkerletter 'oe'.",
  11: "Z-klank zoals in het Nederlandse 'zon'.",
  15: "J-klank zoals in het Nederlandse 'ja'. Wordt in modern Surayt ook gebruikt als klinkerletter 'i'.",
  16: "K-klank zoals in het Nederlandse 'kat'. Met een puntje eronder wordt dit de harde 'ch' zoals in 'lach'.",
  18: "L-klank zoals in het Nederlandse 'lamp'.",
  19: "M-klank zoals in het Nederlandse 'maan'.",
  20: "N-klank zoals in het Nederlandse 'naam'.",
  21: "S-klank zoals in het Nederlandse 'soep'.",
  23: "F-klank zoals in het Nederlandse 'fiets'. Met een puntje erboven wordt dit de harde p-klank.",
  24: "Harde p-klank zoals in het Nederlandse 'pen'. Geschreven als Fe met een puntje erboven.",
  27: "Rollende r-klank zoals in het Nederlandse 'roos'.",
  30: "T-klank zoals in het Nederlandse 'tafel'. Met een puntje eronder wordt dit de Engelse 'th' zoals in 'think'.",
};

export function isVariantLetter(letter: Pick<AlphabetLetterItem, "orderSyriac">): boolean {
  return VARIANT_ORDER_SET.has(letter.orderSyriac);
}

export function getLinkedVariants(
  letter: AlphabetLetterItem,
  allLetters: readonly AlphabetLetterItem[]
): AlphabetLetterItem[] {
  const variantOrders = BASE_TO_VARIANT_ORDERS[letter.orderSyriac];
  if (!variantOrders || variantOrders.length === 0) return [];
  const orderSet = new Set(variantOrders);
  return allLetters
    .filter((candidate) => orderSet.has(candidate.orderSyriac))
    .sort((a, b) => a.orderSyriac - b.orderSyriac);
}

export function getParentBaseLetter(
  letter: AlphabetLetterItem,
  allLetters: readonly AlphabetLetterItem[]
): AlphabetLetterItem | null {
  const baseOrder = VARIANT_TO_BASE_ORDER[letter.orderSyriac];
  if (!baseOrder) return null;
  return allLetters.find((candidate) => candidate.orderSyriac === baseOrder) ?? null;
}

/**
 * Cleans known scraped Dutch typos (missing spaces, 'jaz' -> 'jas') and strips
 * any stray em dashes or middle dots to maintain repository style invariants.
 */
export function cleanAlphabetDutchText(raw: string): string {
  return raw
    .replace(/\bvanv\b/g, "van v")
    .replace(/\bmeligof\b/g, "melig of")
    .replace(/\bjaz\b/g, "jas")
    .replace(/\u2014/g, ", ")
    .replace(/\u00B7/g, ", ")
    .trim();
}

/**
 * Normalizes mixed Latin dot-below (U+0323) to Syriac Rukkaxa (U+0742)
 * for consistent letter matching across scraped examples.
 */
export function normalizeSyriacDiacriticsForMatch(value: string): string {
  return value.replace(/\u0323/g, "\u0742");
}

/**
 * Enriches alphabet letters with verified words from the app's own dictionary
 * where scraped examples_json is empty, attaches missing bayto Begadkefat audio,
 * and cleans known scraped Dutch typos.
 */
export function enrichLettersWithDictionaryWords(
  letters: readonly AlphabetLetterItem[],
  dictionaryWords: readonly WordRow[]
): AlphabetLetterItem[] {
  const byId = new Map<string, WordRow>();
  for (const w of dictionaryWords) {
    byId.set(w.id, w);
  }
  const baytoWord = byId.get("w_u01_bayto_b09966");

  return letters.map((letter) => {
    const cleanedExamples = letter.examples.map((ex) => ({
      ...ex,
      translationNl: cleanAlphabetDutchText(ex.translationNl),
    }));

    let nextExamples = cleanedExamples;
    if (nextExamples.length === 0) {
      const enrichIds = LETTER_ENRICHMENT_WORD_IDS[letter.orderSyriac] ?? [];
      const fallbackWords: AlphabetExampleItem[] = [];
      for (const wordId of enrichIds) {
        const w = byId.get(wordId);
        if (!w) continue;
        fallbackWords.push({
          suraytLat: w.suraytLat,
          suraytSerto: w.suraytSerto,
          translationNl: cleanAlphabetDutchText(w.translationNl),
          highlightLatin: letter.latinChar,
          highlightSerto: letter.sertoIsolated,
          audioUrl: w.audioUrl ?? null,
          audioAltUrl: null,
          audioVerified: Boolean(w.audioUrl),
        });
      }
      if (fallbackWords.length > 0) {
        nextExamples = fallbackWords;
      }
    }

    const nextBegadkefat = letter.begadkefatExamples.map((ex) => {
      const cleanedNl = cleanAlphabetDutchText(ex.translationNl);
      if (!ex.audioUrl && ex.suraytLat.toLowerCase() === "bayto" && baytoWord?.audioUrl) {
        return {
          ...ex,
          translationNl: cleanedNl,
          audioUrl: baytoWord.audioUrl,
          audioVerified: true,
        };
      }
      return { ...ex, translationNl: cleanedNl };
    });

    return {
      ...letter,
      pronunciationNoteNl: cleanAlphabetDutchText(letter.pronunciationNoteNl),
      examples: nextExamples,
      begadkefatExamples: nextBegadkefat,
    };
  });
}

/**
 * Deterministically builds clean, unbroken Serto joining forms in natural Dutch
 * learning order (1 -> 2 for right-only letters, 1 -> 2 -> 3 -> 4 for dual-joining).
 * Context strings are rendered unbroken so Android HarfBuzz cursive shaping stays intact.
 */
export function buildLetterJoiningForms(letter: AlphabetLetterItem): LetterJoiningModel {
  const glyph = letter.sertoIsolated.trim();
  const isRightOnly = letter.joiningType === "right_only";
  const neighbor = glyph.startsWith("ܒ") ? "ܡ" : "ܒ";

  if (isRightOnly) {
    return {
      isRightOnly: true,
      introExplanationNl: JOINING_CONCEPT_EXPLANATION_NL,
      ruleSummaryNl:
        "Deze letter sluit alleen aan op de vorige letter (rechts) en laat los voor de volgende letter (links).",
      cards: [
        {
          key: "isolated_initial",
          labelNl: "Los / Begin",
          stepNumber: 1,
          glyphSerto: glyph,
          contextSerto: `${glyph}${neighbor}`,
          contextCaptionNl: "Begint rechts, laat links los",
          breaksAfter: true,
        },
        {
          key: "medial_final",
          labelNl: "Midden / Einde",
          stepNumber: 2,
          glyphSerto: `${ZWJ}${glyph}`,
          contextSerto: `${neighbor}${glyph}${neighbor}`,
          contextCaptionNl: "Sluit rechts aan, laat links los",
          breaksAfter: true,
        },
      ],
    };
  }

  return {
    isRightOnly: false,
    introExplanationNl: JOINING_CONCEPT_EXPLANATION_NL,
    ruleSummaryNl:
      "Deze letter verbindt aan beide kanten: met de vorige letter (rechts) en de volgende letter (links).",
    cards: [
      {
        key: "isolated",
        labelNl: "Los",
        stepNumber: 1,
        glyphSerto: glyph,
        contextSerto: glyph,
        contextCaptionNl: "Alleenstaand",
        breaksAfter: false,
      },
      {
        key: "initial",
        labelNl: "Begin (rechts)",
        stepNumber: 2,
        glyphSerto: `${glyph}${ZWJ}`,
        contextSerto: `${glyph}${neighbor}`,
        contextCaptionNl: "Verbindt naar links",
        breaksAfter: false,
      },
      {
        key: "medial",
        labelNl: "Midden",
        stepNumber: 3,
        glyphSerto: `${ZWJ}${glyph}${ZWJ}`,
        contextSerto: `${neighbor}${glyph}${neighbor}`,
        contextCaptionNl: "Verbindt beide kanten",
        breaksAfter: false,
      },
      {
        key: "final",
        labelNl: "Einde (links)",
        stepNumber: 4,
        glyphSerto: `${ZWJ}${glyph}`,
        contextSerto: `${neighbor}${glyph}`,
        contextCaptionNl: "Sluit rechts aan",
        breaksAfter: false,
      },
    ],
  };
}

/**
 * Returns a learner-friendly Dutch sound subtitle without caseless-script 'B / b' confusion
 * or raw '-' placeholders.
 */
export function getLetterSoundSummaryNl(letter: AlphabetLetterItem): string {
  if (letter.orderSyriac === 1 || letter.phoneticValue.trim() === "-") {
    return "Klinkerdrager: neemt de klank van het klinkerteken aan";
  }
  const mirror = PHONETIC_MIRROR_BY_ORDER[letter.orderSyriac];
  if (mirror) {
    return `Klank: ${letter.latinChar} (${mirror})`;
  }
  return `Klank: ${letter.latinChar}`;
}

/**
 * Always returns a clean, non-empty Dutch pronunciation explanation for every letter
 * (serving both beginners and deaf/hard-of-hearing learners).
 */
export function getLetterPronunciationNoteNl(letter: AlphabetLetterItem): string {
  const cleaned = cleanAlphabetDutchText(letter.pronunciationNoteNl);
  if (cleaned.length > 0) return cleaned;
  const fallback = FALLBACK_PRONUNCIATION_NOTE_BY_ORDER[letter.orderSyriac];
  if (fallback) return fallback;
  const mirror = PHONETIC_MIRROR_BY_ORDER[letter.orderSyriac];
  if (mirror) return mirror;
  return `Spreek uit als '${letter.latinChar}'.`;
}

export function getLetterContrastTwin(orderSyriac: number): ContrastTwinHint | null {
  return CONTRAST_TWIN_BY_ORDER[orderSyriac] ?? null;
}

/**
 * Resolves an honest, explicitly labeled audio target for any letter card or modal.
 * Base letters play their letter name; extended variants explicitly announce the example word.
 */
export function getCardAudioTarget(letter: AlphabetLetterItem): CardAudioTarget | null {
  if (letter.audioKind === "letter_name" && (letter.audioUrl || letter.audioAltUrl)) {
    return {
      itemKey: letter.id,
      audioUrl: letter.audioUrl,
      audioAltUrl: letter.audioAltUrl,
      buttonLabelNl: `Beluister letternaam (${letter.nameLat})`,
      accessibilityLabelNl: `Beluister letternaam ${letter.nameLat}`,
      isExampleWord: false,
      exampleWordLat: null,
    };
  }
  const firstExample = letter.examples.find((ex) => Boolean(ex.audioUrl || ex.audioAltUrl));
  if (firstExample) {
    return {
      itemKey: `${letter.id}_ex_0`,
      audioUrl: firstExample.audioUrl,
      audioAltUrl: firstExample.audioAltUrl,
      buttonLabelNl: `Hoor '${letter.latinChar}' in '${firstExample.suraytLat}'`,
      accessibilityLabelNl: `Beluister klank ${letter.latinChar} in voorbeeldwoord ${firstExample.suraytLat}`,
      isExampleWord: true,
      exampleWordLat: firstExample.suraytLat,
    };
  }
  return null;
}

function normalizeSearchToken(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function filterAndSortLetters(
  letters: readonly AlphabetLetterItem[],
  options: {
    filter: AlphabetLetterFilter;
    query: string;
    sortOrder: AlphabetSortOrder;
  }
): AlphabetLetterItem[] {
  const normalizedQuery = normalizeSearchToken(options.query);

  const filtered = letters.filter((letter) => {
    if (normalizedQuery.length > 0) {
      const mirror = PHONETIC_MIRROR_BY_ORDER[letter.orderSyriac] ?? "";
      const haystack = normalizeSearchToken(
        `${letter.nameLat} ${letter.latinChar} ${letter.phoneticValue} ${mirror}`
      );
      if (
        !haystack.includes(normalizedQuery) &&
        !normalizeSyriacDiacriticsForMatch(letter.sertoIsolated).includes(
          normalizeSyriacDiacriticsForMatch(options.query.trim())
        )
      ) {
        return false;
      }
      return true;
    }

    if (options.filter === "base") return !isVariantLetter(letter);
    if (options.filter === "variants") return isVariantLetter(letter);
    if (options.filter === "right_only") return letter.joiningType === "right_only";
    return true;
  });

  return [...filtered].sort((a, b) =>
    options.sortOrder === "latin" ? a.orderLatin - b.orderLatin : a.orderSyriac - b.orderSyriac
  );
}

export function buildMasteredLetterOrderSet(
  progressMap: Record<string, ScriptLessonProgressEntry>
): Set<number> {
  const mastered = new Set<number>();
  for (const lesson of SCRIPT_LESSONS) {
    const entry = progressMap[lesson.id];
    const isPassed =
      entry?.status === "completed" ||
      (typeof entry?.bestScore === "number" && entry.bestScore >= SCRIPT_PASS_THRESHOLD_PCT);
    if (isPassed) {
      for (const order of lesson.targetOrderSyriac) {
        mastered.add(order);
      }
    }
  }
  return mastered;
}

interface SuraytVowelMetadata {
  shortLabelNl: string;
  plainSoundNl: string;
  groupKey: "above" | "below" | "letter";
  positionLabelNl: string;
  audioGroupId: string;
  audioExampleIndex: number;
}

const SURAYT_VOWEL_META: Record<string, SuraytVowelMetadata> = {
  vowel_surayt_06: {
    shortLabelNl: "a",
    plainSoundNl: "a (als in 'naam')",
    groupKey: "above",
    positionLabelNl: "Boven de letter",
    audioGroupId: "vowel_phon_13",
    audioExampleIndex: 0,
  },
  vowel_surayt_07: {
    shortLabelNl: "o",
    plainSoundNl: "o (als in 'boot')",
    groupKey: "above",
    positionLabelNl: "Boven de letter",
    audioGroupId: "vowel_phon_15",
    audioExampleIndex: 1,
  },
  vowel_surayt_08: {
    shortLabelNl: "e",
    plainSoundNl: "e (als in 'peer')",
    groupKey: "above",
    positionLabelNl: "Boven de letter",
    audioGroupId: "vowel_phon_14",
    audioExampleIndex: 0,
  },
  vowel_surayt_09: {
    shortLabelNl: "korte a",
    plainSoundNl: "korte a (als in 'bak')",
    groupKey: "below",
    positionLabelNl: "Onder de letter",
    audioGroupId: "vowel_phon_18",
    audioExampleIndex: 0,
  },
  vowel_surayt_10: {
    shortLabelNl: "korte e",
    plainSoundNl: "korte e (als in 'de')",
    groupKey: "below",
    positionLabelNl: "Onder de letter",
    audioGroupId: "vowel_phon_19",
    audioExampleIndex: 0,
  },
  vowel_letter_11: {
    shortLabelNl: "i",
    plainSoundNl: "i (als in 'dier')",
    groupKey: "letter",
    positionLabelNl: "Klinkerletter",
    audioGroupId: "vowel_phon_14",
    audioExampleIndex: 1,
  },
  vowel_letter_12: {
    shortLabelNl: "u",
    plainSoundNl: "oe (als in 'boek')",
    groupKey: "letter",
    positionLabelNl: "Klinkerletter",
    audioGroupId: "vowel_phon_16",
    audioExampleIndex: 1,
  },
};

const PHONETIC_GROUP_LABELS: Record<string, { titleNl: string; subtitleNl: string }> = {
  vowel_phon_13: {
    titleNl: "Klinker a (Ftoḥo)",
    subtitleNl: "Open a-klank boven de letter",
  },
  vowel_phon_14: {
    titleNl: "Klinkers e en i (Rboṣo en Ḥboṣo)",
    subtitleNl: "Vergelijk de e boven de letter met de klinkerletter i",
  },
  vowel_phon_15: {
    titleNl: "Klinker o (Zqofo)",
    subtitleNl: "Ronde o-klank boven de letter",
  },
  vowel_phon_16: {
    titleNl: "Klinker u / oe (Cṣoṣo)",
    subtitleNl: "Klinkerletter oe in Surayt-woorden",
  },
  vowel_phon_17: {
    titleNl: "Klinkers in gesloten lettergrepen",
    subtitleNl: "Luister hoe klinkers klinken voor een eindmedeklinker",
  },
  vowel_phon_18: {
    titleNl: "Korte a (Ftoḥo karyo)",
    subtitleNl: "Korte, lichte a-klank onder de letter",
  },
  vowel_phon_19: {
    titleNl: "Korte e (Rboṣo karyo)",
    subtitleNl: "Korte, doffe e-klank (zoals in 'de') onder de letter",
  },
  vowel_phon_20: {
    titleNl: "Uitspraakvariaties (vergelijk paren)",
    subtitleNl: "Hoor hoe klinkers in dialect en spreektaal kunnen verschuiven",
  },
};

export function buildVowelHubModel(vowels: readonly AlphabetVowelItem[]): VowelHubModel {
  const phoneticById = new Map<string, AlphabetVowelItem>();
  const phoneticRaw: AlphabetVowelItem[] = [];
  const classicalRaw: AlphabetVowelItem[] = [];
  const suraytRaw: AlphabetVowelItem[] = [];

  for (const v of vowels) {
    if (v.system === "phonetic") {
      phoneticById.set(v.id, v);
      phoneticRaw.push(v);
    } else if (v.system === "classical") {
      classicalRaw.push(v);
    } else {
      suraytRaw.push(v);
    }
  }

  const aboveItems: SuraytVowelCardModel[] = [];
  const belowItems: SuraytVowelCardModel[] = [];
  const letterItems: SuraytVowelCardModel[] = [];

  for (const v of suraytRaw) {
    const meta = SURAYT_VOWEL_META[v.id];
    const groupKey: "above" | "below" | "letter" =
      meta?.groupKey ??
      (v.position === "letter"
        ? "letter"
        : v.position === "below" || v.isShort
          ? "below"
          : "above");

    const audioGroup = meta ? phoneticById.get(meta.audioGroupId) : undefined;
    const candidateEx =
      audioGroup?.examples[meta?.audioExampleIndex ?? 0] ??
      audioGroup?.examples.find((ex) => Boolean(ex.audioUrl || ex.audioAltUrl)) ??
      null;
    const audioExample =
      candidateEx && (candidateEx.audioUrl || candidateEx.audioAltUrl) ? candidateEx : null;

    const card: SuraytVowelCardModel = {
      id: v.id,
      nameLat: v.nameLat,
      plainSoundNl: meta?.plainSoundNl ?? v.latinValue,
      shortLabelNl: meta?.shortLabelNl ?? v.latinValue,
      displayCarrierSerto: formatVowelCarrierSerto(v.symbolSerto),
      positionLabelNl: meta?.positionLabelNl ?? "Boven de letter",
      groupKey,
      audioExample,
    };

    if (groupKey === "above") aboveItems.push(card);
    else if (groupKey === "below") belowItems.push(card);
    else letterItems.push(card);
  }

  const suraytGroups: SuraytVowelGroup[] = [
    {
      key: "above" as const,
      titleNl: "NORMALE KLINKERS (BOVEN DE LETTER)",
      subtitleNl: "Staan boven de medeklinker voor heldere a-, o- en e-klanken.",
      items: aboveItems,
    },
    {
      key: "below" as const,
      titleNl: "KORTE KLINKERS (ONDER DE LETTER)",
      subtitleNl: "Staan onder de medeklinker voor korte, snelle klanken.",
      items: belowItems,
    },
    {
      key: "letter" as const,
      titleNl: "KLINKERLETTERS",
      subtitleNl: "In modern Surayt worden i en oe als losse letter geschreven.",
      items: letterItems,
    },
  ].filter((group) => group.items.length > 0);

  const classicalVowels: ClassicalVowelCardModel[] = classicalRaw.map((v) => ({
    id: v.id,
    nameLat: v.nameLat,
    latinValue: v.latinValue,
    displayCarrierSerto: formatVowelCarrierSerto(v.symbolSerto),
  }));

  const phoneticGroups: PhoneticVowelGroupModel[] = phoneticRaw
    .filter((g) => g.examples.length > 0)
    .map((g) => {
      const mapped = PHONETIC_GROUP_LABELS[g.id];
      return {
        id: g.id,
        titleNl: mapped?.titleNl ?? g.latinValue ?? g.nameLat,
        subtitleNl: mapped?.subtitleNl ?? g.explanationNl,
        examples: g.examples,
      };
    });

  return {
    suraytVowelCount: suraytRaw.length,
    suraytGroups,
    classicalVowels,
    phoneticGroups,
  };
}
