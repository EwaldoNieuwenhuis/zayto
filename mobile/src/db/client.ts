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
 * Applies idempotent DDL upgrades (new tables & additive columns) so older on-device
 * databases can safely receive content_version >= 3 UPSERTs without losing user progress.
 */
function ensureSchemaV2(db: SQLite.SQLiteDatabase): void {
  db.execSync(`
    CREATE TABLE IF NOT EXISTS alphabet_letters (
      id TEXT PRIMARY KEY NOT NULL,
      order_syriac INTEGER NOT NULL,
      order_latin INTEGER NOT NULL,
      name_lat TEXT NOT NULL,
      latin_char TEXT NOT NULL,
      latin_upper TEXT NOT NULL,
      phonetic_value TEXT NOT NULL,
      serto_isolated TEXT NOT NULL,
      serto_initial TEXT NOT NULL DEFAULT '',
      serto_medial TEXT NOT NULL DEFAULT '',
      serto_final TEXT NOT NULL DEFAULT '',
      joining_type TEXT NOT NULL DEFAULT 'dual',
      example_initial_serto TEXT NOT NULL DEFAULT '',
      example_medial_serto TEXT NOT NULL DEFAULT '',
      example_final_serto TEXT NOT NULL DEFAULT '',
      is_begadkefat INTEGER NOT NULL DEFAULT 0,
      begadkefat_json TEXT NOT NULL DEFAULT '[]',
      pronunciation_note_nl TEXT NOT NULL DEFAULT '',
      examples_json TEXT NOT NULL DEFAULT '[]',
      audio_url TEXT,
      audio_alt_url TEXT,
      audio_verified INTEGER NOT NULL DEFAULT 0,
      audio_kind TEXT NOT NULL DEFAULT 'letter_name',
      audio_example_label TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS alphabet_vowels (
      id TEXT PRIMARY KEY NOT NULL,
      order_index INTEGER NOT NULL,
      system TEXT NOT NULL,
      name_lat TEXT NOT NULL,
      latin_value TEXT NOT NULL,
      symbol_serto TEXT NOT NULL DEFAULT '',
      position TEXT NOT NULL DEFAULT 'above',
      is_short INTEGER NOT NULL DEFAULT 0,
      explanation_nl TEXT NOT NULL DEFAULT '',
      examples_json TEXT NOT NULL DEFAULT '[]',
      audio_url TEXT,
      audio_alt_url TEXT,
      audio_verified INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS grammar_sections (
      id TEXT PRIMARY KEY NOT NULL,
      lesson_id TEXT REFERENCES lessons(id) ON DELETE SET NULL,
      source_section TEXT NOT NULL,
      order_index INTEGER NOT NULL,
      title_nl TEXT NOT NULL,
      title_surayt_lat TEXT NOT NULL DEFAULT '',
      title_surayt_serto TEXT NOT NULL DEFAULT '',
      summary_nl TEXT NOT NULL DEFAULT '',
      blocks_json TEXT NOT NULL DEFAULT '{}'
    );
    CREATE TABLE IF NOT EXISTS culture_notes (
      id TEXT PRIMARY KEY NOT NULL,
      lesson_id TEXT REFERENCES lessons(id) ON DELETE SET NULL,
      source_section TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'culture',
      title_nl TEXT NOT NULL,
      body_nl TEXT NOT NULL DEFAULT '',
      tables_json TEXT NOT NULL DEFAULT '[]',
      audio_urls_json TEXT NOT NULL DEFAULT '[]',
      images_json TEXT NOT NULL DEFAULT '[]'
    );
    CREATE TABLE IF NOT EXISTS reading_texts (
      id TEXT PRIMARY KEY NOT NULL,
      order_index INTEGER NOT NULL,
      source_section TEXT NOT NULL,
      title_surayt_lat TEXT NOT NULL,
      title_surayt_serto TEXT NOT NULL DEFAULT '',
      title_nl TEXT NOT NULL,
      paragraphs_json TEXT NOT NULL DEFAULT '[]',
      commentary_nl TEXT NOT NULL DEFAULT '',
      exercises_json TEXT NOT NULL DEFAULT '[]'
    );
    CREATE TABLE IF NOT EXISTS lesson_exercises (
      id TEXT PRIMARY KEY NOT NULL,
      lesson_id TEXT REFERENCES lessons(id) ON DELETE SET NULL,
      source_section TEXT NOT NULL,
      exercise_number INTEGER NOT NULL,
      instruction_nl TEXT NOT NULL,
      items_json TEXT NOT NULL DEFAULT '[]'
    );
  `);

  const additiveColumns = [
    "ALTER TABLE lessons ADD COLUMN course_part INTEGER NOT NULL DEFAULT 1;",
    "ALTER TABLE lessons ADD COLUMN source_section TEXT NOT NULL DEFAULT '';",
    "ALTER TABLE words ADD COLUMN source_section TEXT;",
    "ALTER TABLE words ADD COLUMN audio_alt_url TEXT;",
    "ALTER TABLE words ADD COLUMN audio_verified INTEGER NOT NULL DEFAULT 0;",
    "ALTER TABLE sentences ADD COLUMN source_section TEXT;",
    "ALTER TABLE sentences ADD COLUMN audio_alt_url TEXT;",
    "ALTER TABLE sentences ADD COLUMN audio_verified INTEGER NOT NULL DEFAULT 0;",
    "ALTER TABLE alphabet_letters ADD COLUMN audio_kind TEXT NOT NULL DEFAULT 'letter_name';",
    "ALTER TABLE alphabet_letters ADD COLUMN audio_example_label TEXT NOT NULL DEFAULT '';",
  ];
  for (const ddl of additiveColumns) {
    try {
      db.execSync(ddl);
    } catch {
      // Column already exists
    }
  }
  db.execSync("PRAGMA user_version = 2;");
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
    ensureSchemaV2(db);
    const seedDbForRead = SQLite.openDatabaseSync(SEED_DB_NAME);
    const readOptional = (tableName: string): any[] => {
      try {
        return seedDbForRead.getAllSync<any>(`SELECT * FROM ${tableName}`);
      } catch {
        return [];
      }
    };
    const seedLessons = readOptional("lessons");
    const seedWords = readOptional("words");
    const seedSentences = readOptional("sentences");
    const seedConjugations = readOptional("verb_conjugations");
    const seedAlphabetLetters = readOptional("alphabet_letters");
    const seedAlphabetVowels = readOptional("alphabet_vowels");
    const seedGrammarSections = readOptional("grammar_sections");
    const seedCultureNotes = readOptional("culture_notes");
    const seedReadingTexts = readOptional("reading_texts");
    const seedLessonExercises = readOptional("lesson_exercises");
    seedDbForRead.closeSync();

    try {
      db.withTransactionSync(() => {
        for (const l of seedLessons) {
          db.runSync(
            `INSERT INTO lessons (id, slug, title_nl, title_surayt_lat, title_surayt_serto, location_theme, cefr_level, order_index, course_part, source_section, description_nl)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               slug = excluded.slug,
               title_nl = excluded.title_nl,
               title_surayt_lat = excluded.title_surayt_lat,
               title_surayt_serto = excluded.title_surayt_serto,
               location_theme = excluded.location_theme,
               cefr_level = excluded.cefr_level,
               order_index = excluded.order_index,
               course_part = excluded.course_part,
               source_section = excluded.source_section,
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
              l.course_part ?? 1,
              l.source_section ?? "",
              l.description_nl,
            ]
          );
        }

        for (const w of seedWords) {
          db.runSync(
            `INSERT INTO words (id, lesson_id, source_section, surayt_lat, surayt_lat_search, surayt_serto, surayt_serto_unvocalized, root_radicals, part_of_speech, gender, plural_lat, plural_serto, translation_nl, translation_en, translation_de, audio_url, audio_alt_url, audio_verified, audio_local, cefr_level, category)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               lesson_id = excluded.lesson_id,
               source_section = COALESCE(excluded.source_section, words.source_section),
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
               audio_url = excluded.audio_url,
               audio_alt_url = excluded.audio_alt_url,
               audio_verified = excluded.audio_verified,
               audio_local = excluded.audio_local,
               cefr_level = excluded.cefr_level,
               category = excluded.category`,
            [
              w.id,
              w.lesson_id,
              w.source_section ?? null,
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
              w.audio_alt_url ?? null,
              w.audio_verified ?? 0,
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

        // Remove legacy audio-less glossary rows (lesson_id IS NULL) and their untouched 'new' SRS cards
        db.runSync(
          `DELETE FROM srs_cards
           WHERE item_type = 'word' AND status = 'new' AND repetitions = 0
             AND item_id IN (SELECT id FROM words WHERE lesson_id IS NULL OR audio_verified = 0)`
        );
        db.runSync(`DELETE FROM words WHERE lesson_id IS NULL OR audio_verified = 0`);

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
            `INSERT INTO sentences (id, lesson_id, source_section, surayt_lat, surayt_serto, surayt_serto_unvocalized, translation_nl, translation_en, translation_de, cefr_level, category, audio_url, audio_alt_url, audio_verified, audio_local, word_tokens_json)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               lesson_id = excluded.lesson_id,
               source_section = COALESCE(excluded.source_section, sentences.source_section),
               surayt_lat = excluded.surayt_lat,
               surayt_serto = excluded.surayt_serto,
               surayt_serto_unvocalized = excluded.surayt_serto_unvocalized,
               translation_nl = excluded.translation_nl,
               translation_en = excluded.translation_en,
               translation_de = excluded.translation_de,
               cefr_level = excluded.cefr_level,
               category = excluded.category,
               audio_url = COALESCE(excluded.audio_url, sentences.audio_url),
               audio_alt_url = COALESCE(excluded.audio_alt_url, sentences.audio_alt_url),
               audio_verified = excluded.audio_verified,
               audio_local = COALESCE(excluded.audio_local, sentences.audio_local),
               word_tokens_json = excluded.word_tokens_json`,
            [
              s.id,
              s.lesson_id,
              s.source_section ?? null,
              s.surayt_lat,
              s.surayt_serto,
              s.surayt_serto_unvocalized,
              s.translation_nl,
              s.translation_en,
              s.translation_de,
              s.cefr_level,
              s.category,
              s.audio_url,
              s.audio_alt_url ?? null,
              s.audio_verified ?? 0,
              s.audio_local,
              s.word_tokens_json,
            ]
          );
        }

        for (const a of seedAlphabetLetters) {
          db.runSync(
            `INSERT INTO alphabet_letters (id, order_syriac, order_latin, name_lat, latin_char, latin_upper, phonetic_value, serto_isolated, serto_initial, serto_medial, serto_final, joining_type, example_initial_serto, example_medial_serto, example_final_serto, is_begadkefat, begadkefat_json, pronunciation_note_nl, examples_json, audio_url, audio_alt_url, audio_verified, audio_kind, audio_example_label)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               order_syriac = excluded.order_syriac,
               order_latin = excluded.order_latin,
               name_lat = excluded.name_lat,
               latin_char = excluded.latin_char,
               latin_upper = excluded.latin_upper,
               phonetic_value = excluded.phonetic_value,
               serto_isolated = excluded.serto_isolated,
               serto_initial = excluded.serto_initial,
               serto_medial = excluded.serto_medial,
               serto_final = excluded.serto_final,
               joining_type = excluded.joining_type,
               example_initial_serto = excluded.example_initial_serto,
               example_medial_serto = excluded.example_medial_serto,
               example_final_serto = excluded.example_final_serto,
               is_begadkefat = excluded.is_begadkefat,
               begadkefat_json = excluded.begadkefat_json,
               pronunciation_note_nl = excluded.pronunciation_note_nl,
               examples_json = excluded.examples_json,
               audio_url = excluded.audio_url,
               audio_alt_url = excluded.audio_alt_url,
               audio_verified = excluded.audio_verified,
               audio_kind = excluded.audio_kind,
               audio_example_label = excluded.audio_example_label`,
            [
              a.id,
              a.order_syriac,
              a.order_latin,
              a.name_lat,
              a.latin_char,
              a.latin_upper,
              a.phonetic_value,
              a.serto_isolated,
              a.serto_initial,
              a.serto_medial,
              a.serto_final,
              a.joining_type,
              a.example_initial_serto,
              a.example_medial_serto,
              a.example_final_serto,
              a.is_begadkefat,
              a.begadkefat_json,
              a.pronunciation_note_nl,
              a.examples_json,
              a.audio_url,
              a.audio_alt_url,
              a.audio_verified,
              a.audio_kind ?? "letter_name",
              a.audio_example_label ?? "",
            ]
          );
        }

        for (const v of seedAlphabetVowels) {
          db.runSync(
            `INSERT INTO alphabet_vowels (id, order_index, system, name_lat, latin_value, symbol_serto, position, is_short, explanation_nl, examples_json, audio_url, audio_alt_url, audio_verified)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               order_index = excluded.order_index,
               system = excluded.system,
               name_lat = excluded.name_lat,
               latin_value = excluded.latin_value,
               symbol_serto = excluded.symbol_serto,
               position = excluded.position,
               is_short = excluded.is_short,
               explanation_nl = excluded.explanation_nl,
               examples_json = excluded.examples_json,
               audio_url = excluded.audio_url,
               audio_alt_url = excluded.audio_alt_url,
               audio_verified = excluded.audio_verified`,
            [
              v.id,
              v.order_index,
              v.system,
              v.name_lat,
              v.latin_value,
              v.symbol_serto,
              v.position,
              v.is_short,
              v.explanation_nl,
              v.examples_json,
              v.audio_url,
              v.audio_alt_url,
              v.audio_verified,
            ]
          );
        }

        for (const g of seedGrammarSections) {
          db.runSync(
            `INSERT INTO grammar_sections (id, lesson_id, source_section, order_index, title_nl, title_surayt_lat, title_surayt_serto, summary_nl, blocks_json)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               lesson_id = excluded.lesson_id,
               source_section = excluded.source_section,
               order_index = excluded.order_index,
               title_nl = excluded.title_nl,
               title_surayt_lat = excluded.title_surayt_lat,
               title_surayt_serto = excluded.title_surayt_serto,
               summary_nl = excluded.summary_nl,
               blocks_json = excluded.blocks_json`,
            [
              g.id,
              g.lesson_id,
              g.source_section,
              g.order_index,
              g.title_nl,
              g.title_surayt_lat,
              g.title_surayt_serto,
              g.summary_nl,
              g.blocks_json,
            ]
          );
        }

        for (const cn of seedCultureNotes) {
          db.runSync(
            `INSERT INTO culture_notes (id, lesson_id, source_section, category, title_nl, body_nl, tables_json, audio_urls_json, images_json)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               lesson_id = excluded.lesson_id,
               source_section = excluded.source_section,
               category = excluded.category,
               title_nl = excluded.title_nl,
               body_nl = excluded.body_nl,
               tables_json = excluded.tables_json,
               audio_urls_json = excluded.audio_urls_json,
               images_json = excluded.images_json`,
            [
              cn.id,
              cn.lesson_id,
              cn.source_section,
              cn.category,
              cn.title_nl,
              cn.body_nl,
              cn.tables_json,
              cn.audio_urls_json,
              cn.images_json,
            ]
          );
        }

        for (const rt of seedReadingTexts) {
          db.runSync(
            `INSERT INTO reading_texts (id, order_index, source_section, title_surayt_lat, title_surayt_serto, title_nl, paragraphs_json, commentary_nl, exercises_json)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               order_index = excluded.order_index,
               source_section = excluded.source_section,
               title_surayt_lat = excluded.title_surayt_lat,
               title_surayt_serto = excluded.title_surayt_serto,
               title_nl = excluded.title_nl,
               paragraphs_json = excluded.paragraphs_json,
               commentary_nl = excluded.commentary_nl,
               exercises_json = excluded.exercises_json`,
            [
              rt.id,
              rt.order_index,
              rt.source_section,
              rt.title_surayt_lat,
              rt.title_surayt_serto,
              rt.title_nl,
              rt.paragraphs_json,
              rt.commentary_nl,
              rt.exercises_json,
            ]
          );
        }

        for (const ex of seedLessonExercises) {
          db.runSync(
            `INSERT INTO lesson_exercises (id, lesson_id, source_section, exercise_number, instruction_nl, items_json)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               lesson_id = excluded.lesson_id,
               source_section = excluded.source_section,
               exercise_number = excluded.exercise_number,
               instruction_nl = excluded.instruction_nl,
               items_json = excluded.items_json`,
            [
              ex.id,
              ex.lesson_id,
              ex.source_section,
              ex.exercise_number,
              ex.instruction_nl,
              ex.items_json,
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
