import { asc, eq, like, or, sql } from "drizzle-orm";
import { getDb, getRawSqlite } from "../client";
import {
  lessons,
  sentences,
  srsCards,
  verbConjugations,
  words,
  LessonRow,
  WordRow,
  SentenceRow,
  VerbConjugationRow,
} from "../schema";

export type ChapterState = "upcoming" | "in_progress" | "ready_for_exam" | "passed";

export interface LessonWithProgress extends LessonRow {
  totalWords: number;
  learnedWords: number;
  masteredWords: number;
  progressPercent: number;
  examPassed: boolean;
  bestExamScore: number | null;
  needsRemediation: boolean;
  chapterState: ChapterState;
}

/**
 * Haalt alle lessen op gesorteerd op order_index inclusief eerlijke voortgang (repetitions >= 1)
 * én hoofdstuktoets-status uit exam_results.
 */
export async function getAllLessonsWithProgress(): Promise<LessonWithProgress[]> {
  const rawDb = getRawSqlite();
  const rows = rawDb.getAllSync<{
    id: string;
    slug: string;
    title_nl: string;
    title_surayt_lat: string;
    title_surayt_serto: string;
    location_theme: string;
    cefr_level: string;
    order_index: number;
    description_nl: string;
    total_words: number;
    learned_words: number;
    mastered_words: number;
    exam_passed: number | null;
    best_exam_score: number | null;
    needs_remediation: number | null;
  }>(`
    SELECT
      l.*,
      COUNT(w.id) AS total_words,
      SUM(CASE WHEN c.repetitions >= 1 THEN 1 ELSE 0 END) AS learned_words,
      SUM(CASE WHEN c.status = 'mastered' THEN 1 ELSE 0 END) AS mastered_words,
      e.passed AS exam_passed,
      e.best_score AS best_exam_score,
      e.needs_remediation AS needs_remediation
    FROM lessons l
    LEFT JOIN words w ON w.lesson_id = l.id
    LEFT JOIN srs_cards c ON c.item_id = w.id
    LEFT JOIN exam_results e ON e.exam_key = 'chapter_' || l.id
    GROUP BY l.id
    ORDER BY l.order_index ASC, l.id ASC;
  `);

  return rows.map((r) => {
    const total = r.total_words || 0;
    const learned = r.learned_words || 0;
    const progressPercent = total > 0 ? Math.round((learned / total) * 100) : 0;
    const examPassed = Boolean(r.exam_passed);
    const bestExamScore =
      r.best_exam_score !== null && r.best_exam_score !== undefined
        ? r.best_exam_score
        : null;
    const needsRemediation = Boolean(r.needs_remediation);

    let chapterState: ChapterState = "upcoming";
    if (examPassed) {
      chapterState = "passed";
    } else if (total > 0 && learned >= total) {
      chapterState = "ready_for_exam";
    } else if (learned > 0) {
      chapterState = "in_progress";
    }

    return {
      id: r.id,
      slug: r.slug,
      titleNl: r.title_nl,
      titleSuraytLat: r.title_surayt_lat,
      titleSuraytSerto: r.title_surayt_serto,
      locationTheme: r.location_theme,
      cefrLevel: r.cefr_level,
      orderIndex: r.order_index,
      descriptionNl: r.description_nl,
      totalWords: total,
      learnedWords: learned,
      masteredWords: r.mastered_words || 0,
      progressPercent,
      examPassed,
      bestExamScore,
      needsRemediation,
      chapterState,
    };
  });
}

export interface FullLessonBundle {
  lesson: LessonRow;
  words: WordRow[];
  sentences: SentenceRow[];
  conjugationsByWordId: Record<string, VerbConjugationRow[]>;
}

export interface LessonRoundData {
  lesson: LessonRow;
  batchWords: WordRow[];
  distractorPool: WordRow[];
  dialogueSentences: SentenceRow[];
  roundNumber: number;
  totalRounds: number;
  totalLessonWords: number;
  learnedLessonWords: number;
}

function mapRawWordRow(r: any): WordRow {
  return {
    id: r.id,
    lessonId: r.lesson_id,
    suraytLat: r.surayt_lat,
    suraytLatSearch: r.surayt_lat_search,
    suraytSerto: r.surayt_serto,
    suraytSertoUnvocalized: r.surayt_serto_unvocalized,
    rootRadicals: r.root_radicals,
    partOfSpeech: r.part_of_speech,
    gender: r.gender,
    pluralLat: r.plural_lat,
    pluralSerto: r.plural_serto,
    translationNl: r.translation_nl,
    translationEn: r.translation_en,
    translationDe: r.translation_de,
    audioUrl: r.audio_url,
    audioLocal: r.audio_local,
    cefrLevel: r.cefr_level,
    category: r.category,
  };
}

/**
 * Haalt de eerstvolgende micro-ronde (standaard 4 ongeleerde woorden) van een les op,
 * plus een pool van afleiders uit hetzelfde hoofdstuk (of CEFR-niveau).
 */
export async function getLessonRoundData(
  lessonId: string,
  batchSize = 4
): Promise<LessonRoundData | null> {
  const db = getDb();
  const rawDb = getRawSqlite();

  const lessonRows = await db.select().from(lessons).where(eq(lessons.id, lessonId)).limit(1);
  if (!lessonRows.length) return null;
  const lesson = lessonRows[0];

  const orderedRows = rawDb.getAllSync<any>(
    `
    SELECT
      w.*,
      COALESCE(c.status, 'new') AS srs_status,
      COALESCE(c.repetitions, 0) AS srs_reps,
      COALESCE(c.lapses, 0) AS srs_lapses
    FROM words w
    LEFT JOIN srs_cards c ON c.item_id = w.id
    WHERE w.lesson_id = ?
    ORDER BY
      CASE COALESCE(c.status, 'new')
        WHEN 'new' THEN 1
        WHEN 'learning' THEN 2
        WHEN 'review' THEN 3
        ELSE 4
      END ASC,
      COALESCE(c.lapses, 0) DESC,
      COALESCE(c.repetitions, 0) ASC,
      w.id ASC;
    `,
    [lessonId]
  );

  const allLessonWords = orderedRows.map(mapRawWordRow);
  const totalLessonWords = allLessonWords.length;
  const learnedLessonWords = orderedRows.filter(
    (r) => r.srs_status && r.srs_status !== "new"
  ).length;

  const batchWords = allLessonWords.slice(0, batchSize);
  let distractorPool = [...allLessonWords];

  // Vul afleiders aan vanuit zelfde CEFR-niveau als een les < 6 woorden heeft
  if (distractorPool.length < 6) {
    const extraRows = rawDb.getAllSync<any>(
      `SELECT * FROM words WHERE lesson_id != ? AND cefr_level = ? LIMIT 12`,
      [lessonId, lesson.cefrLevel]
    );
    distractorPool = [...distractorPool, ...extraRows.map(mapRawWordRow)];
  }

  const totalRounds = Math.max(1, Math.ceil(totalLessonWords / batchSize));
  const roundNumber = Math.min(
    totalRounds,
    Math.floor(learnedLessonWords / batchSize) + 1
  );

  // Haal echte dialoogzinnen met audio en Nederlandse vertaling op voor dit hoofdstuk
  const rawSents = rawDb.getAllSync<any>(
    `SELECT * FROM sentences WHERE lesson_id = ? AND audio_url IS NOT NULL AND TRIM(translation_nl) != '' LIMIT 12`,
    [lessonId]
  );
  const dialogueSentences: SentenceRow[] = rawSents.map((s) => ({
    id: s.id,
    lessonId: s.lesson_id,
    suraytLat: s.surayt_lat,
    suraytSerto: s.surayt_serto,
    suraytSertoUnvocalized: s.surayt_serto_unvocalized,
    translationNl: s.translation_nl,
    translationEn: s.translation_en,
    translationDe: s.translation_de,
    cefrLevel: s.cefr_level,
    category: s.category,
    audioUrl: s.audio_url,
    audioLocal: s.audio_local,
    wordTokensJson: s.word_tokens_json,
  }));

  return {
    lesson,
    batchWords,
    distractorPool,
    dialogueSentences,
    roundNumber,
    totalRounds,
    totalLessonWords,
    learnedLessonWords,
  };
}

/**
 * Haalt voor een afgeronde les de 8 zwakste/oudste woorden op voor de 'Snel opfrissen'-modus (zonder intro's).
 */
export function getRefreshWordsForLesson(
  lessonId: string,
  limit = 8
): { words: WordRow[]; pool: WordRow[] } {
  const rawDb = getRawSqlite();
  const rows = rawDb.getAllSync<any>(
    `
    SELECT w.*
    FROM words w
    LEFT JOIN srs_cards c ON c.item_id = w.id
    WHERE w.lesson_id = ?
    ORDER BY
      COALESCE(c.lapses, 0) DESC,
      COALESCE(c.next_review_at, 0) ASC,
      COALESCE(c.repetitions, 0) ASC
    `,
    [lessonId]
  );
  const all = rows.map(mapRawWordRow);
  return {
    words: all.slice(0, limit),
    pool: all,
  };
}

/**
 * Haalt alle woorden van een specifiek hoofdstuk op voor de hoofdstuk-woordenlijst.
 */
export function getWordsForLesson(lessonId: string): WordRow[] {
  const rawDb = getRawSqlite();
  const rows = rawDb.getAllSync<any>(
    `SELECT * FROM words WHERE lesson_id = ? ORDER BY surayt_lat ASC`,
    [lessonId]
  );
  return rows.map(mapRawWordRow);
}

/**
 * Laadt een compleet lespakket (woorden, dialogen en werkwoordvervoegingen) voor lesson/[id].tsx.
 */
export async function getLessonBundleById(lessonId: string): Promise<FullLessonBundle | null> {
  const db = getDb();
  const lessonRows = await db.select().from(lessons).where(eq(lessons.id, lessonId)).limit(1);
  if (!lessonRows.length) return null;

  const lessonWords = await db.select().from(words).where(eq(words.lessonId, lessonId));
  const lessonSentences = await db
    .select()
    .from(sentences)
    .where(eq(sentences.lessonId, lessonId));

  const conjugationsByWordId: Record<string, VerbConjugationRow[]> = {};
  for (const w of lessonWords) {
    const conjs = await db
      .select()
      .from(verbConjugations)
      .where(eq(verbConjugations.wordId, w.id));
    if (conjs.length > 0) {
      conjugationsByWordId[w.id] = conjs;
    }
  }

  return {
    lesson: lessonRows[0],
    words: lessonWords,
    sentences: lessonSentences,
    conjugationsByWordId,
  };
}

/**
 * Zoekt realtime in de 1.345+ Surayt woorden op:
 * - Diakriet-vrije Latijnse invoer ('slomo' of 'kthowo')
 * - Exacte Surayt transliteratie ('šlomo', 'kṯowo')
 * - West-Syrisch Serto (met of zonder Zow'e klinkerpunten)
 * - 3-radicale Aramese wortel ('k-ṯ-w')
 * - Nederlandse, Engelse of Duitse vertaling
 */
export async function searchDictionary(
  query: string,
  categoryFilter?: string | null,
  limit = 60
): Promise<WordRow[]> {
  const db = getDb();
  const cleanQuery = query.trim().toLowerCase();

  if (!cleanQuery && (!categoryFilter || categoryFilter === "all")) {
    return db.select().from(words).orderBy(asc(words.suraytLat)).limit(limit);
  }

  const pattern = `%${cleanQuery}%`;
  const searchCond = cleanQuery
    ? or(
        like(words.suraytLatSearch, pattern),
        like(words.suraytLat, pattern),
        like(words.suraytSerto, pattern),
        like(words.suraytSertoUnvocalized, pattern),
        like(words.rootRadicals, pattern),
        like(words.translationNl, pattern),
        like(words.translationEn, pattern),
        like(words.translationDe, pattern)
      )
    : undefined;

  if (categoryFilter && categoryFilter !== "all" && searchCond) {
    return db
      .select()
      .from(words)
      .where(sql`${searchCond} AND ${words.category} = ${categoryFilter}`)
      .limit(limit);
  }

  if (categoryFilter && categoryFilter !== "all") {
    return db
      .select()
      .from(words)
      .where(eq(words.category, categoryFilter))
      .orderBy(asc(words.suraytLat))
      .limit(limit);
  }

  return db.select().from(words).where(searchCond).limit(limit);
}
