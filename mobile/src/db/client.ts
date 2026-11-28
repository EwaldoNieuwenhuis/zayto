import * as SQLite from "expo-sqlite";
import { drizzle, ExpoSQLiteDatabase } from "drizzle-orm/expo-sqlite";
import * as schema from "./schema";

const DB_NAME = "surayt.db";

let sqliteInstance: SQLite.SQLiteDatabase | null = null;
let drizzleInstance: ExpoSQLiteDatabase<typeof schema> | null = null;

/**
 * Initializes the local SQLite database and syncs updated lessons/words
 * from the bundled asset database without losing user progress (SRS/streaks/exams).
 */
export async function initializeDatabase(): Promise<ExpoSQLiteDatabase<typeof schema>> {
  if (drizzleInstance) {
    return drizzleInstance;
  }

  // Check if the local database exists AND contains the required tables
  let isPopulated = false;
  try {
    const checkDb = SQLite.openDatabaseSync(DB_NAME);
    const row = checkDb.getFirstSync<{ count: number }>(
      "SELECT count(*) as count FROM sqlite_master WHERE type='table' AND name='lessons';"
    );
    checkDb.closeSync();
    isPopulated = (row?.count ?? 0) > 0;
  } catch {
    isPopulated = false;
  }

  if (!isPopulated) {
    // First install or empty/corrupt local DB: import directly via Expo SQLite asset loader
    await SQLite.importDatabaseFromAssetAsync(DB_NAME, {
      assetId: require("../../assets/database/surayt.db"),
      forceOverwrite: true,
    });
  } else {
    // Existing populated install: check whether the bundle ships a newer content_version
    try {
      await syncBundledContentIfNeeded();
    } catch (syncErr) {
      console.warn("Failed to sync bundled database, using existing local database:", syncErr);
    }
  }

  sqliteInstance = SQLite.openDatabaseSync(DB_NAME);
  sqliteInstance.execSync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS exam_results (
      exam_key TEXT PRIMARY KEY NOT NULL,
      exam_type TEXT NOT NULL,
      passed INTEGER NOT NULL DEFAULT 0,
      best_score INTEGER NOT NULL DEFAULT 0,
      attempts INTEGER NOT NULL DEFAULT 0,
      needs_remediation INTEGER NOT NULL DEFAULT 0,
      remediation_word_ids_json TEXT NOT NULL DEFAULT '[]',
      passed_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS exam_sessions (
      exam_key TEXT PRIMARY KEY NOT NULL,
      exam_type TEXT NOT NULL,
      questions_json TEXT NOT NULL,
      answers_json TEXT NOT NULL DEFAULT '[]',
      current_index INTEGER NOT NULL DEFAULT 0,
      leave_warnings INTEGER NOT NULL DEFAULT 0,
      started_at INTEGER NOT NULL,
      time_limit_sec INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'in_progress'
    );
  `);

  drizzleInstance = drizzle(sqliteInstance, { schema });
  return drizzleInstance;
}

/**
 * Compares 'content_version' between the local user database and the bundled asset DB.
 * Runs a non-destructive JS-driven withTransactionSync UPSERT when a newer version is bundled.
 */
async function syncBundledContentIfNeeded(): Promise<void> {
  const SEED_DB_NAME = "surayt_seed_tmp.db";
  await SQLite.importDatabaseFromAssetAsync(SEED_DB_NAME, {
    assetId: require("../../assets/database/surayt.db"),
    forceOverwrite: true,
  });

  try {
    // Compare version numbers without ATTACH DATABASE
    const seedDb = SQLite.openDatabaseSync(SEED_DB_NAME);
    const bundledVersionRow = seedDb.getFirstSync<{ value: string }>(
      "SELECT value FROM app_meta WHERE key = 'content_version'"
    );
    seedDb.closeSync();

    const db = SQLite.openDatabaseSync(DB_NAME);
    let localVersionRow: { value: string } | null = null;
    try {
      localVersionRow = db.getFirstSync<{ value: string }>(
        "SELECT value FROM main.app_meta WHERE key = 'content_version'"
      );
    } catch {}

    const localVer = parseInt(localVersionRow?.value ?? "0", 10);
    const bundledVer = parseInt(bundledVersionRow?.value ?? "1", 10);

    if (bundledVer <= localVer) {
      // Already up-to-date, no migration needed
      db.closeSync();
      return;
    }

    // Migrate via JS transaction (reliable on Android & iOS without ATTACH DATABASE path issues)
    const seedDbForRead = SQLite.openDatabaseSync(SEED_DB_NAME);
    const seedLessons = seedDbForRead.getAllSync<any>("SELECT * FROM lessons");
    const seedWords = seedDbForRead.getAllSync<any>("SELECT * FROM words");
    const seedSentences = seedDbForRead.getAllSync<any>("SELECT * FROM sentences");
    const seedConjugations = seedDbForRead.getAllSync<any>("SELECT * FROM verb_conjugations");
    seedDbForRead.closeSync();

    try {
      db.withTransactionSync(() => {
        for (const l of seedLessons) {
          db.runSync(
            `INSERT INTO lessons (id, slug, title_nl, title_surayt_lat, title_surayt_serto, location_theme, cefr_level, order_index, description_nl)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               slug = excluded.slug,
               title_nl = excluded.title_nl,
               title_surayt_lat = excluded.title_surayt_lat,
               title_surayt_serto = excluded.title_surayt_serto,
               location_theme = excluded.location_theme,
               cefr_level = excluded.cefr_level,
               order_index = excluded.order_index,
               description_nl = excluded.description_nl`,
            [
              l.id,
              l.slug,
              l.title_nl,
              l.title_surayt_lat,
              l.title_surayt_serto,
              l.location_theme,
              l.cefr_level,
              l.order_index,
              l.description_nl,
            ]
          );
        }

        for (const w of seedWords) {
          db.runSync(
            `INSERT INTO words (id, lesson_id, surayt_lat, surayt_lat_search, surayt_serto, surayt_serto_unvocalized, root_radicals, part_of_speech, gender, plural_lat, plural_serto, translation_nl, translation_en, translation_de, audio_url, audio_local, cefr_level, category)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               lesson_id = excluded.lesson_id,
               surayt_lat = excluded.surayt_lat,
               surayt_lat_search = excluded.surayt_lat_search,
               surayt_serto = excluded.surayt_serto,
               surayt_serto_unvocalized = excluded.surayt_serto_unvocalized,
               root_radicals = COALESCE(excluded.root_radicals, words.root_radicals),
               part_of_speech = excluded.part_of_speech,
               gender = COALESCE(excluded.gender, words.gender),
               plural_lat = COALESCE(excluded.plural_lat, words.plural_lat),
               plural_serto = COALESCE(excluded.plural_serto, words.plural_serto),
               translation_nl = excluded.translation_nl,
               translation_en = excluded.translation_en,
               translation_de = excluded.translation_de,
               audio_url = COALESCE(excluded.audio_url, words.audio_url),
               audio_local = COALESCE(excluded.audio_local, words.audio_local),
               cefr_level = excluded.cefr_level,
               category = excluded.category`,
            [
              w.id,
              w.lesson_id,
              w.surayt_lat,
              w.surayt_lat_search,
              w.surayt_serto,
              w.surayt_serto_unvocalized,
              w.root_radicals,
              w.part_of_speech,
              w.gender,
              w.plural_lat,
              w.plural_serto,
              w.translation_nl,
              w.translation_en,
              w.translation_de,
              w.audio_url,
              w.audio_local,
              w.cefr_level,
              w.category,
            ]
          );
          db.runSync(
            `INSERT OR IGNORE INTO srs_cards (item_id, item_type, status, next_review_at) VALUES (?, 'word', 'new', 0)`,
            [w.id]
          );
        }

        for (const c of seedConjugations) {
          db.runSync(
            `INSERT INTO verb_conjugations (word_id, tense, person, surayt_lat, surayt_serto)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(word_id, tense, person) DO UPDATE SET
               surayt_lat = excluded.surayt_lat,
               surayt_serto = excluded.surayt_serto`,
            [c.word_id, c.tense, c.person, c.surayt_lat, c.surayt_serto]
          );
        }

        for (const s of seedSentences) {
          db.runSync(
            `INSERT INTO sentences (id, lesson_id, surayt_lat, surayt_serto, surayt_serto_unvocalized, translation_nl, translation_en, translation_de, cefr_level, category, audio_url, audio_local, word_tokens_json)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               lesson_id = excluded.lesson_id,
               surayt_lat = excluded.surayt_lat,
               surayt_serto = excluded.surayt_serto,
               surayt_serto_unvocalized = excluded.surayt_serto_unvocalized,
               translation_nl = excluded.translation_nl,
               translation_en = excluded.translation_en,
               translation_de = excluded.translation_de,
               cefr_level = excluded.cefr_level,
               category = excluded.category,
               audio_url = COALESCE(excluded.audio_url, sentences.audio_url),
               audio_local = COALESCE(excluded.audio_local, sentences.audio_local),
               word_tokens_json = excluded.word_tokens_json`,
            [
              s.id,
              s.lesson_id,
              s.surayt_lat,
              s.surayt_serto,
              s.surayt_serto_unvocalized,
              s.translation_nl,
              s.translation_en,
              s.translation_de,
              s.cefr_level,
              s.category,
              s.audio_url,
              s.audio_local,
              s.word_tokens_json,
            ]
          );
        }

        // Remove the 4 legacy dummy lessons with dead corpus.surayt.com 404 links
        db.execSync(`
          DELETE FROM srs_cards
          WHERE item_id IN (
            SELECT id FROM words
            WHERE lesson_id IN ('lesson_midyat_01', 'lesson_morgabriel_02', 'lesson_mardin_03', 'lesson_hah_04')
          );
          DELETE FROM words
          WHERE lesson_id IN ('lesson_midyat_01', 'lesson_morgabriel_02', 'lesson_mardin_03', 'lesson_hah_04');
          DELETE FROM sentences
          WHERE lesson_id IN ('lesson_midyat_01', 'lesson_morgabriel_02', 'lesson_mardin_03', 'lesson_hah_04');
          DELETE FROM lessons
          WHERE id IN ('lesson_midyat_01', 'lesson_morgabriel_02', 'lesson_mardin_03', 'lesson_hah_04');
        `);

        db.runSync(
          `INSERT INTO app_meta (key, value) VALUES ('content_version', ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
          [String(bundledVer)]
        );
      });
    } catch (migrateErr) {
      console.warn("Failed to complete database migration:", migrateErr);
    } finally {
      db.closeSync();
    }
  } finally {
    try {
      SQLite.deleteDatabaseSync(SEED_DB_NAME);
    } catch {}
  }
}

export function getDb(): ExpoSQLiteDatabase<typeof schema> {
  if (!drizzleInstance) {
    throw new Error("Database is not initialized. Call initializeDatabase() first.");
  }
  return drizzleInstance;
}

export function getRawSqlite(): SQLite.SQLiteDatabase {
  if (!sqliteInstance) {
    throw new Error("SQLite instance is not initialized.");
  }
  return sqliteInstance;
}
