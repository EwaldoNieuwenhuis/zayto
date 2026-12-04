import fs from "fs";
import path from "path";
import initSqlJs from "sql.js";
import { drizzle } from "drizzle-orm/sql-js";
import * as schema from "../../src/db/schema";

const TEST_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lessons (
  id TEXT PRIMARY KEY NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  title_nl TEXT NOT NULL,
  title_surayt_lat TEXT NOT NULL,
  title_surayt_serto TEXT NOT NULL,
  location_theme TEXT NOT NULL,
  cefr_level TEXT NOT NULL DEFAULT 'A1',
  order_index INTEGER NOT NULL,
  course_part INTEGER NOT NULL DEFAULT 1,
  source_section TEXT NOT NULL DEFAULT '',
  description_nl TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS words (
  id TEXT PRIMARY KEY NOT NULL,
  lesson_id TEXT REFERENCES lessons(id) ON DELETE SET NULL,
  source_section TEXT,
  surayt_lat TEXT NOT NULL,
  surayt_lat_search TEXT NOT NULL,
  surayt_serto TEXT NOT NULL,
  surayt_serto_unvocalized TEXT NOT NULL,
  root_radicals TEXT,
  part_of_speech TEXT NOT NULL,
  gender TEXT,
  plural_lat TEXT,
  plural_serto TEXT,
  translation_nl TEXT NOT NULL,
  translation_en TEXT NOT NULL,
  translation_de TEXT NOT NULL,
  audio_url TEXT,
  audio_alt_url TEXT,
  audio_verified INTEGER NOT NULL DEFAULT 0,
  audio_local TEXT,
  cefr_level TEXT NOT NULL DEFAULT 'A1',
  category TEXT NOT NULL DEFAULT 'alledaags'
);

CREATE TABLE IF NOT EXISTS lesson_words (
  lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  word_id TEXT NOT NULL REFERENCES words(id) ON DELETE CASCADE,
  source_section TEXT,
  context_translation_nl TEXT,
  PRIMARY KEY (lesson_id, word_id)
);

CREATE TABLE IF NOT EXISTS verb_conjugations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  word_id TEXT NOT NULL REFERENCES words(id) ON DELETE CASCADE,
  tense TEXT NOT NULL,
  person TEXT NOT NULL,
  surayt_lat TEXT NOT NULL,
  surayt_serto TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sentences (
  id TEXT PRIMARY KEY NOT NULL,
  lesson_id TEXT REFERENCES lessons(id) ON DELETE SET NULL,
  source_section TEXT,
  surayt_lat TEXT NOT NULL,
  surayt_serto TEXT NOT NULL,
  surayt_serto_unvocalized TEXT NOT NULL,
  translation_nl TEXT NOT NULL,
  translation_en TEXT NOT NULL,
  translation_de TEXT NOT NULL,
  cefr_level TEXT NOT NULL DEFAULT 'A1',
  category TEXT NOT NULL,
  audio_url TEXT,
  audio_alt_url TEXT,
  audio_verified INTEGER NOT NULL DEFAULT 0,
  audio_local TEXT,
  word_tokens_json TEXT NOT NULL
);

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

CREATE TABLE IF NOT EXISTS srs_cards (
  item_id TEXT PRIMARY KEY NOT NULL,
  item_type TEXT NOT NULL DEFAULT 'word',
  status TEXT NOT NULL DEFAULT 'new',
  easiness_factor REAL NOT NULL DEFAULT 2.5,
  stability REAL NOT NULL DEFAULT 0.0,
  difficulty REAL NOT NULL DEFAULT 5.0,
  interval_days INTEGER NOT NULL DEFAULT 0,
  repetitions INTEGER NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  correct_streak INTEGER NOT NULL DEFAULT 0,
  total_reviews INTEGER NOT NULL DEFAULT 0,
  total_correct INTEGER NOT NULL DEFAULT 0,
  avg_response_ms INTEGER NOT NULL DEFAULT 0,
  last_reviewed_at INTEGER,
  next_review_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS srs_review_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id TEXT NOT NULL,
  skill_pillar TEXT NOT NULL,
  rating INTEGER NOT NULL,
  is_correct INTEGER NOT NULL,
  response_time_ms INTEGER NOT NULL,
  reviewed_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_activity (
  date_iso TEXT PRIMARY KEY NOT NULL,
  study_seconds INTEGER NOT NULL DEFAULT 0,
  reviews_completed INTEGER NOT NULL DEFAULT 0,
  lessons_completed INTEGER NOT NULL DEFAULT 0,
  xp_earned INTEGER NOT NULL DEFAULT 0
);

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

CREATE TABLE IF NOT EXISTS study_milestones (
  key TEXT PRIMARY KEY NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed',
  best_score INTEGER,
  completed_at INTEGER NOT NULL
);
`;

export async function createTestDrizzleDb() {
  const wasmPath = path.resolve(__dirname, "../../node_modules/sql.js/dist/sql-wasm.wasm");
  const wasmBinary = fs.readFileSync(wasmPath);
  const SQL = await initSqlJs({
    wasmBinary: wasmBinary.buffer.slice(
      wasmBinary.byteOffset,
      wasmBinary.byteOffset + wasmBinary.byteLength
    ),
  });
  const sqlDb = new SQL.Database();
  sqlDb.exec(TEST_SCHEMA_SQL);
  const db = drizzle(sqlDb, { schema });
  return { db, sqlDb };
}
