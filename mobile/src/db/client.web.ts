import initSqlJs, { Database } from "sql.js";
import { drizzle, SQLJsDatabase } from "drizzle-orm/sql-js";
import { Asset } from "expo-asset";
import * as schema from "./schema";

let sqlJsDbInstance: Database | null = null;
let drizzleInstance: SQLJsDatabase<typeof schema> | null = null;

export interface RawSqliteSyncAdapter {
  getAllSync<T = any>(query: string, params?: any[]): T[];
  getFirstSync<T = any>(query: string, params?: any[]): T | null;
  execSync(sql: string): void;
  runSync(sql: string, params?: any[]): { changes: number; lastInsertRowId: number };
}

let rawSqliteAdapter: RawSqliteSyncAdapter | null = null;

/**
 * Normalizes query parameters for sql.js (e.g., booleans to 0/1).
 */
function normalizeParams(params?: any[]): any[] {
  if (!params || !Array.isArray(params)) return [];
  return params.map((p) => {
    if (typeof p === "boolean") return p ? 1 : 0;
    if (p === undefined) return null;
    return p;
  });
}

const EXPECTED_SQL_WASM_SHA256 = "38c14f6e379210bc942bdc4ebca44e7bfdb4318ecc1c72ca666a28fdce96670a";

async function verifyWasmDigest(wasmBinary: ArrayBuffer): Promise<void> {
  if (typeof globalThis.crypto?.subtle?.digest !== "function") {
    return;
  }
  const digestBuffer = await globalThis.crypto.subtle.digest("SHA-256", wasmBinary);
  const actualHex = Array.from(new Uint8Array(digestBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  if (actualHex !== EXPECTED_SQL_WASM_SHA256) {
    throw new Error(
      `sql-wasm.wasm integrity mismatch (expected ${EXPECTED_SQL_WASM_SHA256}, got ${actualHex}).`
    );
  }
}

/**
 * Initializes the SQLite database in the browser via sql.js (WebAssembly).
 * Loads both surayt.db and sql-wasm.wasm from local bundled assets (zero third-party CDN fetch).
 */
export async function initializeDatabase(): Promise<SQLJsDatabase<typeof schema>> {
  if (drizzleInstance) {
    return drizzleInstance;
  }

  // 1. Resolve local bundled surayt.db and sql-wasm.wasm assets
  const dbAsset = Asset.fromModule(require("../../assets/database/surayt.db"));
  const wasmAsset = Asset.fromModule(require("sql.js/dist/sql-wasm.wasm"));
  await Promise.all([dbAsset.downloadAsync(), wasmAsset.downloadAsync()]);
  const dbUri = dbAsset.localUri || dbAsset.uri;
  const wasmUri = wasmAsset.localUri || wasmAsset.uri;

  if (!dbUri) {
    throw new Error("Failed to load bundled surayt.db asset on web.");
  }
  if (!wasmUri) {
    throw new Error("Failed to load bundled sql-wasm.wasm asset on web.");
  }

  // 2. Fetch local bundled database and WebAssembly bytes in parallel
  const [dbResponse, wasmResponse] = await Promise.all([fetch(dbUri), fetch(wasmUri)]);

  if (!dbResponse.ok) {
    throw new Error(`Failed to download surayt.db: HTTP status ${dbResponse.status}`);
  }
  if (!wasmResponse.ok) {
    throw new Error(`Failed to load bundled sql-wasm.wasm: HTTP status ${wasmResponse.status}`);
  }

  const [dbBuffer, wasmBinary] = await Promise.all([
    dbResponse.arrayBuffer(),
    wasmResponse.arrayBuffer(),
  ]);

  await verifyWasmDigest(wasmBinary);

  // 3. Initialize sql.js WebAssembly with verified local binary
  const SQL = await initSqlJs({ wasmBinary });

  sqlJsDbInstance = new SQL.Database(new Uint8Array(dbBuffer));

  // 4. Build synchronous adapter compatible with expo-sqlite's SQLiteDatabase interface
  rawSqliteAdapter = {
    getAllSync<T = any>(query: string, params: any[] = []): T[] {
      if (!sqlJsDbInstance) {
        throw new Error("SQLite instance is not initialized.");
      }
      const stmt = sqlJsDbInstance.prepare(query);
      const cleanParams = normalizeParams(params);
      if (cleanParams.length > 0) {
        stmt.bind(cleanParams);
      }
      const rows: T[] = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T);
      }
      stmt.free();
      return rows;
    },

    getFirstSync<T = any>(query: string, params: any[] = []): T | null {
      if (!sqlJsDbInstance) {
        throw new Error("SQLite instance is not initialized.");
      }
      const stmt = sqlJsDbInstance.prepare(query);
      const cleanParams = normalizeParams(params);
      if (cleanParams.length > 0) {
        stmt.bind(cleanParams);
      }
      let row: T | null = null;
      if (stmt.step()) {
        row = stmt.getAsObject() as T;
      }
      stmt.free();
      return row;
    },

    execSync(sql: string): void {
      if (!sqlJsDbInstance) {
        throw new Error("SQLite instance is not initialized.");
      }
      sqlJsDbInstance.exec(sql);
    },

    runSync(sql: string, params: any[] = []): { changes: number; lastInsertRowId: number } {
      if (!sqlJsDbInstance) {
        throw new Error("SQLite instance is not initialized.");
      }
      const cleanParams = normalizeParams(params);
      sqlJsDbInstance.run(sql, cleanParams);
      return {
        changes: sqlJsDbInstance.getRowsModified(),
        lastInsertRowId: 0,
      };
    },
  };

  // Ensure exam, study milestone & lesson_words tables exist on web as well
  sqlJsDbInstance.exec(`
    CREATE TABLE IF NOT EXISTS lesson_words (
      lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      word_id TEXT NOT NULL REFERENCES words(id) ON DELETE CASCADE,
      source_section TEXT,
      context_translation_nl TEXT,
      PRIMARY KEY (lesson_id, word_id)
    );
    CREATE INDEX IF NOT EXISTS idx_lesson_words_lesson ON lesson_words(lesson_id);
    CREATE INDEX IF NOT EXISTS idx_lesson_words_word ON lesson_words(word_id);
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
  `);

  // 5. Initialize Drizzle ORM with the sql.js driver
  drizzleInstance = drizzle(sqlJsDbInstance, { schema });
  return drizzleInstance;
}

export function getDb(): SQLJsDatabase<typeof schema> {
  if (!drizzleInstance) {
    throw new Error("Database is not initialized. Call initializeDatabase() first.");
  }
  return drizzleInstance;
}

export function getRawSqlite(): RawSqliteSyncAdapter {
  if (!rawSqliteAdapter) {
    throw new Error("SQLite instance is not initialized.");
  }
  return rawSqliteAdapter;
}
