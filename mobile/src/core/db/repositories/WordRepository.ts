import { and, asc, eq, inArray, isNotNull, lt, ne, or, sql } from "drizzle-orm";
import {
  lessons,
  lessonWords,
  SentenceRow,
  sentences,
  srsCards,
  verbConjugations,
  WordRow,
  words,
} from "../../../db/schema";
import { BaseRepository } from "./BaseRepository";
import { buildWordDetailContext } from "../../../features/dictionary/wordContextGraph";

export type DictionaryLearningState = "new" | "learning" | "mastered";

export interface WordLessonRef {
  lessonId: string;
  titleNl: string | null;
  orderIndex: number;
  cefrLevel: string;
  contextTranslationNl: string | null;
}

export interface DictionaryWordEntry {
  word: WordRow;
  lessonTitleNl: string | null;
  lessonOrderIndex: number | null;
  lessons: WordLessonRef[];
  learningState: DictionaryLearningState;
  repetitions: number;
  hasConjugations: boolean;
}

export interface WordDetailContext {
  exampleSentences: SentenceRow[];
  expressions: DictionaryWordEntry[];
  componentWords: DictionaryWordEntry[];
  relatedWords: DictionaryWordEntry[];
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
    const mapped = this.db
      .select({ word: words })
      .from(lessonWords)
      .innerJoin(words, eq(words.id, lessonWords.wordId))
      .where(eq(lessonWords.lessonId, lessonId))
      .orderBy(asc(words.suraytLat))
      .all();

    if (mapped.length > 0) {
      return mapped.map((r) => r.word);
    }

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
   * Returns the complete offline dictionary catalog enriched with multi-lesson metadata,
   * honest SRS learning state, and verb conjugation availability.
   */
  getDictionaryCatalog(): DictionaryWordEntry[] {
    const conjRows = this.db
      .select({ wordId: verbConjugations.wordId })
      .from(verbConjugations)
      .all();
    const conjugatedIds = new Set(conjRows.map((r) => r.wordId));

    const lessonLinkRows = this.db
      .select({
        wordId: lessonWords.wordId,
        lessonId: lessonWords.lessonId,
        contextTranslationNl: lessonWords.contextTranslationNl,
        titleNl: lessons.titleNl,
        orderIndex: lessons.orderIndex,
        cefrLevel: lessons.cefrLevel,
      })
      .from(lessonWords)
      .innerJoin(lessons, eq(lessons.id, lessonWords.lessonId))
      .orderBy(asc(lessons.orderIndex), asc(lessons.id))
      .all();

    const lessonsByWordId = new Map<string, WordLessonRef[]>();
    for (const link of lessonLinkRows) {
      const list = lessonsByWordId.get(link.wordId) ?? [];
      list.push({
        lessonId: link.lessonId,
        titleNl: link.titleNl ?? null,
        orderIndex: link.orderIndex,
        cefrLevel: link.cefrLevel,
        contextTranslationNl: link.contextTranslationNl ?? null,
      });
      lessonsByWordId.set(link.wordId, list);
    }

    const rows = this.db
      .select({
        word: words,
        lessonTitleNl: lessons.titleNl,
        lessonOrderIndex: lessons.orderIndex,
        lessonCefrLevel: lessons.cefrLevel,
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

      const linkedLessons = lessonsByWordId.get(row.word.id) ?? [];
      const fallbackLessons: WordLessonRef[] =
        linkedLessons.length > 0
          ? linkedLessons
          : row.word.lessonId && row.lessonOrderIndex !== null
            ? [
                {
                  lessonId: row.word.lessonId,
                  titleNl: row.lessonTitleNl ?? null,
                  orderIndex: row.lessonOrderIndex,
                  cefrLevel: row.lessonCefrLevel ?? row.word.cefrLevel,
                  contextTranslationNl: null,
                },
              ]
            : [];

      const primaryLesson = fallbackLessons[0] ?? null;

      return {
        word: row.word,
        lessonTitleNl: primaryLesson?.titleNl ?? row.lessonTitleNl ?? null,
        lessonOrderIndex: primaryLesson?.orderIndex ?? row.lessonOrderIndex ?? null,
        lessons: fallbackLessons,
        learningState,
        repetitions,
        hasConjugations: conjugatedIds.has(row.word.id),
      };
    });
  }

  /**
   * Returns verified multi-word example sentences (including plural matches),
   * dictionary expressions containing the word, constituent component words,
   * and genuinely lexically related words (zero unrelated lesson-peer filler).
   */
  getWordDetailContext(word: WordRow, catalog?: DictionaryWordEntry[]): WordDetailContext {
    const cleanLatSearch =
      word.suraytLatSearch.trim().toLowerCase().split(/[,;/]/)[0]?.trim() ?? "";
    const cleanLatRaw = word.suraytLat.trim().toLowerCase().split(/[,;/]/)[0]?.trim() ?? "";
    const cleanSerto =
      word.suraytSertoUnvocalized
        .trim()
        .split(/[,;܆/]/)[0]
        ?.trim() ?? "";
    const pluralLatParts = (word.pluralLat ?? "")
      .split(/[,;/]/)
      .map((p) => p.trim().toLowerCase())
      .filter((p) => p.length >= 2);
    const pluralSertoParts = (word.pluralSerto ?? "")
      .split(/[,;܆/،]/)
      .map((p) => p.replace(/[\u0730-\u074A\u0640]/g, "").trim())
      .filter((p) => p.length >= 2);

    const candidateConds = [];
    if (cleanLatSearch.length >= 2) {
      const latSearchPattern = `%${escapeLikePattern(cleanLatSearch)}%`;
      candidateConds.push(sql`lower(${sentences.suraytLat}) LIKE ${latSearchPattern} ESCAPE '\\'`);
    }
    if (cleanLatRaw.length >= 2 && cleanLatRaw !== cleanLatSearch) {
      const latRawPattern = `%${escapeLikePattern(cleanLatRaw)}%`;
      candidateConds.push(sql`lower(${sentences.suraytLat}) LIKE ${latRawPattern} ESCAPE '\\'`);
    }
    for (const pluralLat of pluralLatParts) {
      const pPattern = `%${escapeLikePattern(pluralLat)}%`;
      candidateConds.push(sql`lower(${sentences.suraytLat}) LIKE ${pPattern} ESCAPE '\\'`);
    }
    if (cleanSerto.length >= 2) {
      const sertoPattern = `%${escapeLikePattern(cleanSerto)}%`;
      candidateConds.push(
        sql`${sentences.suraytSertoUnvocalized} LIKE ${sertoPattern} ESCAPE '\\'`
      );
    }
    for (const pluralSerto of pluralSertoParts) {
      const psPattern = `%${escapeLikePattern(pluralSerto)}%`;
      candidateConds.push(sql`${sentences.suraytSertoUnvocalized} LIKE ${psPattern} ESCAPE '\\'`);
    }

    let candidateSentences: SentenceRow[] = [];
    if (candidateConds.length > 0) {
      const matchCond = candidateConds.length === 1 ? candidateConds[0] : or(...candidateConds);
      const hasTranslationCond = sql`length(trim(coalesce(${sentences.translationNl}, ''))) > 0`;
      candidateSentences = this.db
        .select()
        .from(sentences)
        .where(and(hasTranslationCond, matchCond))
        .limit(18)
        .all();
    }

    const effectiveCatalog = catalog ?? this.getDictionaryCatalog();
    return buildWordDetailContext(word, effectiveCatalog, candidateSentences);
  }
}
