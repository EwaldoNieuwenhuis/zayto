import { asc, eq } from "drizzle-orm";
import {
  alphabetLetters,
  AlphabetLetterRow,
  alphabetVowels,
  AlphabetVowelRow,
} from "../../../db/schema";
import { BaseRepository } from "./BaseRepository";

export interface AlphabetExampleItem {
  suraytLat: string;
  suraytSerto: string;
  translationNl: string;
  highlightLatin: string | null;
  highlightSerto: string | null;
  audioUrl: string | null;
  audioAltUrl: string | null;
  audioVerified: boolean;
}

export type AlphabetAudioKind = "letter_name" | "none";

export interface AlphabetLetterItem {
  id: string;
  orderSyriac: number;
  orderLatin: number;
  nameLat: string;
  latinChar: string;
  latinUpper: string;
  phoneticValue: string;
  sertoIsolated: string;
  sertoInitial: string;
  sertoMedial: string;
  sertoFinal: string;
  joiningType: "dual" | "right_only";
  exampleInitialSerto: string;
  exampleMedialSerto: string;
  exampleFinalSerto: string;
  isBegadkefat: boolean;
  begadkefatExamples: AlphabetExampleItem[];
  pronunciationNoteNl: string;
  examples: AlphabetExampleItem[];
  audioUrl: string | null;
  audioAltUrl: string | null;
  audioVerified: boolean;
  audioKind: AlphabetAudioKind;
  audioExampleLabel: string;
}

export type AlphabetVowelSystem = "classical" | "surayt" | "phonetic";

export interface AlphabetVowelItem {
  id: string;
  orderIndex: number;
  system: AlphabetVowelSystem;
  nameLat: string;
  latinValue: string;
  symbolSerto: string;
  position: string;
  isShort: boolean;
  explanationNl: string;
  examples: AlphabetExampleItem[];
  audioUrl: string | null;
  audioAltUrl: string | null;
  audioVerified: boolean;
}

function parseExampleList(rawJson: string): AlphabetExampleItem[] {
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
      .map((item) => ({
        suraytLat: String(item.surayt_lat ?? item.suraytLat ?? ""),
        suraytSerto: String(item.surayt_serto ?? item.suraytSerto ?? ""),
        translationNl: String(item.translation_nl ?? item.translationNl ?? ""),
        highlightLatin:
          typeof item.highlight_latin === "string"
            ? item.highlight_latin
            : typeof item.highlightLatin === "string"
              ? item.highlightLatin
              : null,
        highlightSerto:
          typeof item.highlight_serto === "string"
            ? item.highlight_serto
            : typeof item.highlightSerto === "string"
              ? item.highlightSerto
              : null,
        audioUrl:
          typeof item.audio_url === "string"
            ? item.audio_url
            : typeof item.audioUrl === "string"
              ? item.audioUrl
              : null,
        audioAltUrl:
          typeof item.audio_alt_url === "string"
            ? item.audio_alt_url
            : typeof item.audioAltUrl === "string"
              ? item.audioAltUrl
              : null,
        audioVerified: Boolean(item.audio_verified ?? item.audioVerified),
      }));
  } catch {
    return [];
  }
}

function mapLetterRow(row: AlphabetLetterRow): AlphabetLetterItem {
  return {
    id: row.id,
    orderSyriac: row.orderSyriac,
    orderLatin: row.orderLatin,
    nameLat: row.nameLat,
    latinChar: row.latinChar,
    latinUpper: row.latinUpper,
    phoneticValue: row.phoneticValue,
    sertoIsolated: row.sertoIsolated,
    sertoInitial: row.sertoInitial,
    sertoMedial: row.sertoMedial,
    sertoFinal: row.sertoFinal,
    joiningType: row.joiningType === "right_only" ? "right_only" : "dual",
    exampleInitialSerto: row.exampleInitialSerto,
    exampleMedialSerto: row.exampleMedialSerto,
    exampleFinalSerto: row.exampleFinalSerto,
    isBegadkefat: row.isBegadkefat === 1,
    begadkefatExamples: parseExampleList(row.begadkefatJson),
    pronunciationNoteNl: row.pronunciationNoteNl,
    examples: parseExampleList(row.examplesJson),
    audioUrl: row.audioUrl ?? null,
    audioAltUrl: row.audioAltUrl ?? null,
    audioVerified: row.audioVerified === 1,
    audioKind: row.audioKind === "letter_name" && Boolean(row.audioUrl) ? "letter_name" : "none",
    audioExampleLabel: row.audioExampleLabel ?? "",
  };
}

function mapVowelRow(row: AlphabetVowelRow): AlphabetVowelItem {
  const normalizedSystem: AlphabetVowelSystem =
    row.system === "classical" || row.system === "phonetic" ? row.system : "surayt";

  return {
    id: row.id,
    orderIndex: row.orderIndex,
    system: normalizedSystem,
    nameLat: row.nameLat,
    latinValue: row.latinValue,
    symbolSerto: row.symbolSerto,
    position: row.position,
    isShort: row.isShort === 1,
    explanationNl: row.explanationNl,
    examples: parseExampleList(row.examplesJson),
    audioUrl: row.audioUrl ?? null,
    audioAltUrl: row.audioAltUrl ?? null,
    audioVerified: row.audioVerified === 1,
  };
}

/**
 * Drizzle ORM repository for Western Syriac (Serto) & Latin Surayt alphabet letters and vowels.
 */
export class AlphabetRepository extends BaseRepository {
  /**
   * Returns all 31 Surayt alphabet letters ordered either by Syriac-Aramaic or Latin sequence.
   */
  public getAllLetters(order: "syriac" | "latin" = "syriac"): AlphabetLetterItem[] {
    const orderColumn =
      order === "latin" ? asc(alphabetLetters.orderLatin) : asc(alphabetLetters.orderSyriac);
    const rows = this.db.select().from(alphabetLetters).orderBy(orderColumn).all();
    return rows.map(mapLetterRow);
  }

  /**
   * Returns a single alphabet letter with its joining forms, Begadkefat pairs, and examples.
   */
  public getLetterById(id: string): AlphabetLetterItem | null {
    const row = this.db.select().from(alphabetLetters).where(eq(alphabetLetters.id, id)).get();
    return row ? mapLetterRow(row) : null;
  }

  /**
   * Returns Surayt vowel records (classical Zow'e, modern Surayt vowels, or phonetic groups).
   */
  public getAllVowels(system?: AlphabetVowelSystem): AlphabetVowelItem[] {
    const rows = system
      ? this.db
          .select()
          .from(alphabetVowels)
          .where(eq(alphabetVowels.system, system))
          .orderBy(asc(alphabetVowels.orderIndex))
          .all()
      : this.db.select().from(alphabetVowels).orderBy(asc(alphabetVowels.orderIndex)).all();
    return rows.map(mapVowelRow);
  }
}
