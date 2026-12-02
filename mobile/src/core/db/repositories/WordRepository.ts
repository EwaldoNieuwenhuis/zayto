import { and, asc, eq, inArray, isNotNull, lt, ne, or, sql } from "drizzle-orm";
import { lessons, srsCards, WordRow, words } from "../../../db/schema";
import { BaseRepository } from "./BaseRepository";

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
}
