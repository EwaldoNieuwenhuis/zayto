import type { Database as SqlJsDatabase } from "sql.js";
import { createTestDrizzleDb } from "../../setup/createTestDrizzleDb";
import {
  AnalyticsRepository,
  LessonRepository,
  WordRepository,
} from "../../../src/core/db/repositories";
import { lessons, srsCards, srsReviewLogs, verbConjugations, words } from "../../../src/db/schema";
import {
  SeedWordRecord,
  SqliteParam,
  syncAndReconcileWords,
  SyncSqliteExecutor,
} from "../../../src/db/seedReconciliation";

function wrapSqlJsExecutor(sqlDb: SqlJsDatabase): SyncSqliteExecutor {
  return {
    getAllSync<T = Record<string, unknown>>(source: string, params: SqliteParam[] = []): T[] {
      const stmt = sqlDb.prepare(source);
      if (params.length > 0) {
        stmt.bind(params);
      }
      const rows: T[] = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T);
      }
      stmt.free();
      return rows;
    },
    getFirstSync<T = Record<string, unknown>>(
      source: string,
      params: SqliteParam[] = []
    ): T | null {
      const stmt = sqlDb.prepare(source);
      if (params.length > 0) {
        stmt.bind(params);
      }
      const row = stmt.step() ? (stmt.getAsObject() as T) : null;
      stmt.free();
      return row;
    },
    runSync(source: string, params: SqliteParam[] = []) {
      sqlDb.run(source, params);
    },
  };
}

function makeSeedWord(overrides: Partial<SeedWordRecord> & { id: string }): SeedWordRecord {
  return {
    lesson_id: "lesson_01_shlomo",
    source_section: "1.1",
    surayt_lat: "shlomo",
    surayt_lat_search: "shlomo",
    surayt_serto: "ܫܠܳܡܳܐ",
    surayt_serto_unvocalized: "ܫܠܡܐ",
    root_radicals: "š-l-m",
    part_of_speech: "noun",
    gender: "m",
    plural_lat: null,
    plural_serto: null,
    translation_nl: "hallo",
    translation_en: "hello",
    translation_de: "hallo",
    audio_url: "https://textbook.surayt.com/files/audio/shlomo.mp3",
    audio_alt_url: null,
    audio_verified: 1,
    audio_local: `audio/words/${overrides.id}.mp3`,
    cefr_level: "A1",
    category: "alledaags",
    ...overrides,
  };
}

describe("v5 seed word reconciliation (syncAndReconcileWords)", () => {
  test("preserves studied unverified chapter words without orphaning SRS cards and removes untouched legacy cross-matched words", async () => {
    const { db, sqlDb } = await createTestDrizzleDb();
    const executor = wrapSqlJsExecutor(sqlDb);
    const nowMs = 1_700_000_000_000;

    db.insert(lessons)
      .values({
        id: "lesson_01_shlomo",
        slug: "shlomo",
        titleNl: "Begroetingen",
        titleSuraytLat: "Shlomo",
        titleSuraytSerto: "ܫܠܳܡܳܐ",
        locationTheme: "Midyat",
        cefrLevel: "A1",
        orderIndex: 1,
        coursePart: 1,
        sourceSection: "1.1",
        descriptionNl: "Hoofdstuk 1",
      })
      .run();

    // Seed pre-v5 local DB state with 5 distinct legacy word scenarios:
    // 1. Retained verified chapter word (already studied)
    // 2. Studied unverified chapter word (absent from v5 seed, no replacement)
    // 3. Untouched legacy cross-matched chapter word (audio_verified = 1 in v4, absent from v5 seed)
    // 4. Studied legacy cross-matched chapter word (audio_verified = 1 in v4, absent from v5 seed)
    // 5. Untouched audio-less glossary word (lesson_id = null)
    db.insert(words)
      .values([
        {
          id: "w_retained",
          lessonId: "lesson_01_shlomo",
          suraytLat: "shlomo",
          suraytLatSearch: "shlomo",
          suraytSerto: "ܫܠܳܡܳܐ",
          suraytSertoUnvocalized: "ܫܠܡܐ",
          partOfSpeech: "noun",
          translationNl: "hallo (oud)",
          translationEn: "hello",
          translationDe: "hallo",
          audioUrl: "https://old.example/shlomo.mp3",
          audioVerified: 1,
          cefrLevel: "A1",
          category: "alledaags",
        },
        {
          id: "w_studied_unverified",
          lessonId: "lesson_01_shlomo",
          suraytLat: "qayto",
          suraytLatSearch: "qayto",
          suraytSerto: "ܩܰܝܛܳܐ",
          suraytSertoUnvocalized: "ܩܝܛܐ",
          partOfSpeech: "noun",
          translationNl: "zomer",
          translationEn: "summer",
          translationDe: "Sommer",
          audioUrl: null,
          audioVerified: 0,
          cefrLevel: "A1",
          category: "alledaags",
        },
        {
          id: "w_legacy_crossmatched_untouched",
          lessonId: "lesson_01_shlomo",
          suraytLat: "dawro",
          suraytLatSearch: "dawro",
          suraytSerto: "ܕܰܘܪܳܐ",
          suraytSertoUnvocalized: "ܕܘܪܐ",
          partOfSpeech: "noun",
          translationNl: "beurt",
          translationEn: "turn",
          translationDe: "Reihe",
          audioUrl: "https://textbook.surayt.com/files/audio/wrong_crossmatch.mp3",
          audioVerified: 1,
          audioLocal: "audio/words/w_legacy_crossmatched_untouched.mp3",
          cefrLevel: "A1",
          category: "alledaags",
        },
        {
          id: "w_legacy_crossmatched_studied",
          lessonId: "lesson_01_shlomo",
          suraytLat: "tarco",
          suraytLatSearch: "tarco",
          suraytSerto: "ܬܰܪܥܳܐ",
          suraytSertoUnvocalized: "ܬܪܥܐ",
          partOfSpeech: "noun",
          translationNl: "deur",
          translationEn: "door",
          translationDe: "Tuer",
          audioUrl: "https://textbook.surayt.com/files/audio/wrong_crossmatch_2.mp3",
          audioAltUrl: "https://textbook.surayt.com/files/audio/wrong_alt.mp3",
          audioVerified: 1,
          audioLocal: "audio/words/w_legacy_crossmatched_studied.mp3",
          cefrLevel: "A1",
          category: "alledaags",
        },
        {
          id: "w_glossary_untouched",
          lessonId: null,
          suraytLat: "sathwo",
          suraytLatSearch: "sathwo",
          suraytSerto: "ܣܰܬ݂ܘܳܐ",
          suraytSertoUnvocalized: "ܣܬܘܐ",
          partOfSpeech: "noun",
          translationNl: "winter",
          translationEn: "winter",
          translationDe: "Winter",
          audioUrl: null,
          audioVerified: 0,
          cefrLevel: "B1",
          category: "woordenlijst",
        },
      ])
      .run();

    db.insert(verbConjugations)
      .values({
        wordId: "w_legacy_crossmatched_untouched",
        tense: "present",
        person: "3ms",
        suraytLat: "kodayar",
        suraytSerto: "ܟܳܕܰܝܰܪ",
      })
      .run();

    db.insert(srsCards)
      .values([
        {
          itemId: "w_retained",
          itemType: "word",
          status: "review",
          repetitions: 2,
          intervalDays: 6,
          correctStreak: 2,
          totalReviews: 2,
          totalCorrect: 2,
          lastReviewedAt: nowMs - 86_400_000,
          nextReviewAt: nowMs + 86_400_000,
        },
        {
          itemId: "w_studied_unverified",
          itemType: "word",
          status: "review",
          repetitions: 3,
          intervalDays: 14,
          correctStreak: 3,
          totalReviews: 4,
          totalCorrect: 3,
          lapses: 1,
          lastReviewedAt: nowMs - 86_400_000,
          nextReviewAt: nowMs - 1_000,
        },
        {
          itemId: "w_legacy_crossmatched_untouched",
          itemType: "word",
          status: "new",
          repetitions: 0,
          totalReviews: 0,
          nextReviewAt: 0,
        },
        {
          itemId: "w_legacy_crossmatched_studied",
          itemType: "word",
          status: "learning",
          repetitions: 1,
          intervalDays: 1,
          correctStreak: 1,
          totalReviews: 1,
          totalCorrect: 1,
          lastReviewedAt: nowMs - 3_600_000,
          nextReviewAt: nowMs - 500,
        },
        {
          itemId: "w_glossary_untouched",
          itemType: "word",
          status: "new",
          repetitions: 0,
          totalReviews: 0,
          nextReviewAt: 0,
        },
      ])
      .run();

    // New v5 seed contains only verified words: updated w_retained + newly added w_new_verified
    const v5Seed: SeedWordRecord[] = [
      makeSeedWord({
        id: "w_retained",
        translation_nl: "hallo",
        audio_url: "https://textbook.surayt.com/files/audio/shlomo_v5.mp3",
      }),
      makeSeedWord({
        id: "w_new_verified",
        surayt_lat: "bayto",
        surayt_lat_search: "bayto",
        surayt_serto: "ܒܰܝܬܳܐ",
        surayt_serto_unvocalized: "ܒܝܬܐ",
        translation_nl: "huis",
        translation_en: "house",
        translation_de: "Haus",
        audio_url: "https://textbook.surayt.com/files/audio/bayto_v5.mp3",
      }),
    ];

    const summary = syncAndReconcileWords(executor, v5Seed);

    expect(summary).toEqual({
      upserted: 2,
      deletedUntouched: 2,
      migratedStudied: 0,
      preservedStudied: 2,
    });

    const wordRepo = new WordRepository(db as any);
    const analyticsRepo = new AnalyticsRepository(db as any);
    const lessonRepo = new LessonRepository(db as any);

    // 1. Untouched legacy cross-matched word (despite old audio_verified = 1) and untouched glossary word are gone
    expect(wordRepo.getByIds(["w_legacy_crossmatched_untouched", "w_glossary_untouched"])).toEqual(
      []
    );
    const remainingConj = db.select().from(verbConjugations).all();
    expect(remainingConj).toEqual([]);

    // 2. Studied unverified chapter word is preserved with its SRS card (not orphaned)
    const preservedUnverified = wordRepo.getByIds(["w_studied_unverified"])[0];
    expect(preservedUnverified).toBeDefined();
    expect(preservedUnverified.audioUrl).toBeNull();
    expect(preservedUnverified.audioVerified).toBe(0);

    // 3. Studied legacy cross-matched word is preserved with its stale cross-matched audio scrubbed
    const preservedCrossmatched = wordRepo.getByIds(["w_legacy_crossmatched_studied"])[0];
    expect(preservedCrossmatched).toBeDefined();
    expect(preservedCrossmatched.audioUrl).toBeNull();
    expect(preservedCrossmatched.audioAltUrl).toBeNull();
    expect(preservedCrossmatched.audioLocal).toBeNull();
    expect(preservedCrossmatched.audioVerified).toBe(0);

    // 4. Retained studied word received updated v5 metadata while keeping SRS progress
    const retained = wordRepo.getByIds(["w_retained"])[0];
    expect(retained.translationNl).toBe("hallo");
    expect(retained.audioUrl).toBe("https://textbook.surayt.com/files/audio/shlomo_v5.mp3");

    // 5. Zero orphaned SRS cards: every srs_cards row joins to an existing words row
    const allCards = db.select().from(srsCards).all();
    const allWordIds = new Set(
      db
        .select({ id: words.id })
        .from(words)
        .all()
        .map((w) => w.id)
    );
    expect(allCards.length).toBe(4);
    for (const card of allCards) {
      expect(allWordIds.has(card.itemId)).toBe(true);
    }

    // 6. Vocabulary breakdown and due review queue agree (no ghost due cards)
    const breakdown = analyticsRepo.getVocabularyBreakdown(nowMs);
    expect(breakdown.total).toBe(4);
    expect(breakdown.dueNowCount).toBe(2);
    const dueQueue = analyticsRepo.getDueReviewQueue(10, nowMs);
    expect(dueQueue.map((c) => c.word.id).sort()).toEqual([
      "w_legacy_crossmatched_studied",
      "w_studied_unverified",
    ]);

    // 7. Chapter progress counts remain consistent
    const lessonProgress = lessonRepo.getAllWithProgress()[0];
    expect(lessonProgress.totalWords).toBe(4);
    expect(lessonProgress.learnedWords).toBe(3);
  });

  test("migrates studied SRS state and review logs when a removed word has a matching verified seed word", async () => {
    const { db, sqlDb } = await createTestDrizzleDb();
    const executor = wrapSqlJsExecutor(sqlDb);
    const nowMs = 1_700_000_000_000;

    db.insert(lessons)
      .values({
        id: "lesson_02_iqartho",
        slug: "iqartho",
        titleNl: "Familie",
        titleSuraytLat: "Iqartho",
        titleSuraytSerto: "ܐܝܩܰܪܬ݂ܳܐ",
        locationTheme: "Midyat",
        cefrLevel: "A1",
        orderIndex: 2,
        coursePart: 1,
        sourceSection: "2.1",
        descriptionNl: "Hoofdstuk 2",
      })
      .run();

    // Legacy studied word (removed ID) whose normalized Latin form matches a verified v5 seed word
    db.insert(words)
      .values({
        id: "w_legacy_duplicate_babo",
        lessonId: "lesson_02_iqartho",
        suraytLat: "babo",
        suraytLatSearch: "babo",
        suraytSerto: "ܒܰܒܳܐ",
        suraytSertoUnvocalized: "ܒܒܐ",
        partOfSpeech: "noun",
        translationNl: "vader",
        translationEn: "father",
        translationDe: "Vater",
        audioUrl: null,
        audioVerified: 0,
        cefrLevel: "A1",
        category: "familie",
      })
      .run();

    db.insert(srsCards)
      .values({
        itemId: "w_legacy_duplicate_babo",
        itemType: "word",
        status: "mastered",
        easinessFactor: 2.7,
        intervalDays: 30,
        repetitions: 5,
        correctStreak: 5,
        totalReviews: 6,
        totalCorrect: 5,
        lapses: 1,
        avgResponseMs: 1200,
        lastReviewedAt: nowMs - 86_400_000,
        nextReviewAt: nowMs + 86_400_000 * 29,
      })
      .run();

    db.insert(srsReviewLogs)
      .values([
        {
          itemId: "w_legacy_duplicate_babo",
          skillPillar: "serto_reading",
          rating: 3,
          isCorrect: 1,
          responseTimeMs: 1100,
          reviewedAt: nowMs - 100_000,
        },
        {
          itemId: "w_legacy_duplicate_babo",
          skillPillar: "vocabulary",
          rating: 4,
          isCorrect: 1,
          responseTimeMs: 1300,
          reviewedAt: nowMs - 50_000,
        },
      ])
      .run();

    const v5Seed: SeedWordRecord[] = [
      makeSeedWord({
        id: "w_v5_verified_babo",
        lesson_id: "lesson_02_iqartho",
        surayt_lat: "babo",
        surayt_lat_search: "babo",
        surayt_serto: "ܒܰܒܳܐ",
        surayt_serto_unvocalized: "ܒܒܐ",
        translation_nl: "vader",
        translation_en: "father",
        translation_de: "Vater",
        audio_url: "https://textbook.surayt.com/files/audio/babo_v5.mp3",
      }),
    ];

    const summary = syncAndReconcileWords(executor, v5Seed);

    expect(summary).toEqual({
      upserted: 1,
      deletedUntouched: 0,
      migratedStudied: 1,
      preservedStudied: 0,
    });

    // Old word and old card are removed; verified seed word inherited full studied progress and logs
    const remainingWords = db.select().from(words).all();
    expect(remainingWords.map((w) => w.id)).toEqual(["w_v5_verified_babo"]);

    const remainingCards = db.select().from(srsCards).all();
    expect(remainingCards).toHaveLength(1);
    expect(remainingCards[0].itemId).toBe("w_v5_verified_babo");
    expect(remainingCards[0].status).toBe("mastered");
    expect(remainingCards[0].repetitions).toBe(5);
    expect(remainingCards[0].intervalDays).toBe(30);
    expect(remainingCards[0].correctStreak).toBe(5);

    const logs = db.select().from(srsReviewLogs).all();
    expect(logs).toHaveLength(2);
    expect(logs.every((l) => l.itemId === "w_v5_verified_babo")).toBe(true);
  });
});
