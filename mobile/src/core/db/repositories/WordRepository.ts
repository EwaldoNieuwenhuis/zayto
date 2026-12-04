import { and, asc, eq, inArray, isNotNull, lt, ne, or, sql } from "drizzle-orm";
import {
  lessons,
  SentenceRow,
  sentences,
  srsCards,
  verbConjugations,
  WordRow,
  words,
} from "../../../db/schema";
import { BaseRepository } from "./BaseRepository";

export type DictionaryLearningState = "new" | "learning" | "mastered";

export interface DictionaryWordEntry {
  word: WordRow;
  lessonTitleNl: string | null;
  lessonOrderIndex: number | null;
  learningState: DictionaryLearningState;
  repetitions: number;
  hasConjugations: boolean;
}

export interface WordDetailContext {
  exampleSentences: SentenceRow[];
  relatedWords: WordRow[];
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export class WordRepository extends BaseRepository {
  getTotalWordCount(): number {
    const row = this.db
      .select({ count: sql<number>`count(*)` })
      .from(words)
      .get();
    return row?.count ?? 0;
  }

  getByIds(wordIds: string[]): WordRow[] {
    if (!wordIds.length) return [];
    return this.db.select().from(words).where(inArray(words.id, wordIds)).all();
  }

  getForLesson(lessonId: string): WordRow[] {
    return this.db
      .select()
      .from(words)
      .where(eq(words.lessonId, lessonId))
      .orderBy(asc(words.suraytLat))
      .all();
  }

  getDistractorPool(limit = 80): WordRow[] {
    return this.db.select().from(words).orderBy(asc(words.id)).limit(limit).all();
  }

  getExtraPoolByCefr(excludeLessonId: string, cefrLevel: string, limit = 40): WordRow[] {
    return this.db
      .select()
      .from(words)
      .where(and(ne(words.lessonId, excludeLessonId), eq(words.cefrLevel, cefrLevel)))
      .limit(limit)
      .all();
  }

  getSpiralReviewWords(maxOrderIndex: number, limit = 3): WordRow[] {
    const rows = this.db
      .select({
        word: words,
        lapses: srsCards.lapses,
      })
      .from(words)
      .innerJoin(lessons, eq(lessons.id, words.lessonId))
      .leftJoin(srsCards, eq(srsCards.itemId, words.id))
      .where(lt(lessons.orderIndex, maxOrderIndex))
      .all();

    rows.sort((a, b) => (b.lapses ?? 0) - (a.lapses ?? 0));
    return rows.slice(0, limit).map((r) => r.word);
  }

  getWordOfTheDay(date = new Date()): WordRow | null {
    const allAudioWords = this.db
      .select()
      .from(words)
      .where(isNotNull(words.audioUrl))
      .orderBy(asc(words.id))
      .all();

    if (!allAudioWords.length) return null;
    const daySeed = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
    return allAudioWords[daySeed % allAudioWords.length];
  }

  searchDictionary(query: string, categoryFilter?: string | null, limit = 60): WordRow[] {
    const cleanQuery = query.trim().toLowerCase();
    const hasCategory = Boolean(categoryFilter && categoryFilter !== "all");

    if (!cleanQuery && !hasCategory) {
      return this.db.select().from(words).orderBy(asc(words.suraytLat)).limit(limit).all();
    }

    const pattern = `%${escapeLikePattern(cleanQuery)}%`;
    const searchCond = cleanQuery
      ? or(
          sql`${words.suraytLatSearch} LIKE ${pattern} ESCAPE '\\'`,
          sql`${words.suraytLat} LIKE ${pattern} ESCAPE '\\'`,
          sql`${words.suraytSerto} LIKE ${pattern} ESCAPE '\\'`,
          sql`${words.suraytSertoUnvocalized} LIKE ${pattern} ESCAPE '\\'`,
          sql`${words.rootRadicals} LIKE ${pattern} ESCAPE '\\'`,
          sql`${words.translationNl} LIKE ${pattern} ESCAPE '\\'`,
          sql`${words.translationEn} LIKE ${pattern} ESCAPE '\\'`,
          sql`${words.translationDe} LIKE ${pattern} ESCAPE '\\'`
        )
      : undefined;

    if (hasCategory && searchCond) {
      return this.db
        .select()
        .from(words)
        .where(and(searchCond, eq(words.category, categoryFilter!)))
        .limit(limit)
        .all();
    }

    if (hasCategory) {
      return this.db
        .select()
        .from(words)
        .where(eq(words.category, categoryFilter!))
        .orderBy(asc(words.suraytLat))
        .limit(limit)
        .all();
    }

    return this.db.select().from(words).where(searchCond).limit(limit).all();
  }

  /**
   * Returns the complete offline dictionary catalog enriched with lesson metadata,
   * honest SRS learning state, and verb conjugation availability.
   */
  getDictionaryCatalog(): DictionaryWordEntry[] {
    const conjRows = this.db
      .select({ wordId: verbConjugations.wordId })
      .from(verbConjugations)
      .all();
    const conjugatedIds = new Set(conjRows.map((r) => r.wordId));

    const rows = this.db
      .select({
        word: words,
        lessonTitleNl: lessons.titleNl,
        lessonOrderIndex: lessons.orderIndex,
        srsStatus: srsCards.status,
        repetitions: srsCards.repetitions,
      })
      .from(words)
      .leftJoin(lessons, eq(lessons.id, words.lessonId))
      .leftJoin(srsCards, eq(srsCards.itemId, words.id))
      .where(or(isNotNull(words.audioUrl), isNotNull(words.audioAltUrl)))
      .orderBy(asc(words.suraytLat))
      .all();

    return rows.map((row) => {
      const repetitions = row.repetitions ?? 0;
      let learningState: DictionaryLearningState = "new";
      if (row.srsStatus === "mastered") {
        learningState = "mastered";
      } else if (repetitions >= 1) {
        learningState = "learning";
      }

      return {
        word: row.word,
        lessonTitleNl: row.lessonTitleNl ?? null,
        lessonOrderIndex: row.lessonOrderIndex ?? null,
        learningState,
        repetitions,
        hasConjugations: conjugatedIds.has(row.word.id),
      };
    });
  }

  /**
   * Returns example sentences and semantically or topically related words
   * for the dictionary detail sheet.
   */
  getWordDetailContext(word: WordRow): WordDetailContext {
    const cleanLat = word.suraytLatSearch.trim().toLowerCase();
    const cleanSerto = word.suraytSertoUnvocalized.trim();

    const sentenceMatches: SentenceRow[] = [];
    const seenSentenceIds = new Set<string>();

    if (cleanLat.length >= 2) {
      const latPattern = `%${escapeLikePattern(cleanLat)}%`;
      const sertoPattern = cleanSerto.length >= 2 ? `%${escapeLikePattern(cleanSerto)}%` : null;
      const matchCond = sertoPattern
        ? or(
            sql`lower(${sentences.suraytLat}) LIKE ${latPattern} ESCAPE '\\'`,
            sql`${sentences.suraytSertoUnvocalized} LIKE ${sertoPattern} ESCAPE '\\'`
          )
        : sql`lower(${sentences.suraytLat}) LIKE ${latPattern} ESCAPE '\\'`;

      const directHits = this.db.select().from(sentences).where(matchCond).limit(3).all();
      for (const hit of directHits) {
        if (!seenSentenceIds.has(hit.id)) {
          seenSentenceIds.add(hit.id);
          sentenceMatches.push(hit);
        }
      }
    }

    if (sentenceMatches.length === 0 && word.lessonId) {
      const lessonHits = this.db
        .select()
        .from(sentences)
        .where(eq(sentences.lessonId, word.lessonId))
        .limit(2)
        .all();
      for (const hit of lessonHits) {
        if (!seenSentenceIds.has(hit.id)) {
          seenSentenceIds.add(hit.id);
          sentenceMatches.push(hit);
        }
      }
    }

    const relatedWords: WordRow[] = [];
    const seenWordIds = new Set<string>([word.id]);

    if (cleanLat.length >= 4) {
      const stemPrefix = `${escapeLikePattern(cleanLat.slice(0, 4))}%`;
      const stemHits = this.db
        .select()
        .from(words)
        .where(
          and(
            ne(words.id, word.id),
            or(isNotNull(words.audioUrl), isNotNull(words.audioAltUrl)),
            sql`${words.suraytLatSearch} LIKE ${stemPrefix} ESCAPE '\\'`
          )
        )
        .orderBy(asc(words.suraytLat))
        .limit(4)
        .all();
      for (const candidate of stemHits) {
        if (!seenWordIds.has(candidate.id) && relatedWords.length < 4) {
          seenWordIds.add(candidate.id);
          relatedWords.push(candidate);
        }
      }
    }

    if (relatedWords.length < 4 && word.lessonId) {
      const lessonPeers = this.db
        .select()
        .from(words)
        .where(
          and(
            eq(words.lessonId, word.lessonId),
            ne(words.id, word.id),
            or(isNotNull(words.audioUrl), isNotNull(words.audioAltUrl))
          )
        )
        .orderBy(asc(words.suraytLat))
        .limit(8)
        .all();
      for (const peer of lessonPeers) {
        if (!seenWordIds.has(peer.id) && relatedWords.length < 4) {
          seenWordIds.add(peer.id);
          relatedWords.push(peer);
        }
      }
    }

    return {
      exampleSentences: sentenceMatches,
      relatedWords,
    };
  }
}
