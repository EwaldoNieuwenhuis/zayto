import {
  AlphabetExampleItem,
  AlphabetLetterItem,
  ScriptLessonProgressEntry,
} from "../../../core/db/repositories";
import { WordRow } from "../../../db/schema";
import {
  CONTRAST_TWIN_BY_ORDER,
  ContrastTwinHint,
  PHONETIC_MIRROR_BY_ORDER,
  SCRIPT_LESSONS,
  SCRIPT_PASS_THRESHOLD_PCT,
} from "../engine/scriptCurriculum";

export {
  buildLetterJoiningForms,
  JOINING_CONCEPT_EXPLANATION_NL,
  LetterJoiningFormCard,
  LetterJoiningModel,
} from "./letterJoiningModel";
export {
  buildVowelHubModel,
  ClassicalVowelCardModel,
  PhoneticVowelGroupModel,
  SuraytVowelCardModel,
  SuraytVowelGroup,
  VowelHubModel,
} from "./vowelHubModel";

export type AlphabetLetterFilter = "base" | "variants" | "right_only" | "all";
export type AlphabetSortOrder = "syriac" | "latin";

export interface CardAudioTarget {
  itemKey: string;
  audioUrl: string | null;
  audioAltUrl: string | null;
  buttonLabelNl: string;
  accessibilityLabelNl: string;
  isExampleWord: boolean;
  exampleWordLat: string | null;
}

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

export const VARIANT_ORDER_SET = new Set<number>(
  Object.values(BASE_TO_VARIANT_ORDERS).flat()
);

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
