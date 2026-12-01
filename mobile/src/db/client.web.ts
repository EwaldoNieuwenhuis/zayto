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

/**
 * Initializes the SQLite database in the browser via sql.js (WebAssembly).
 * Loads the same bundled surayt.db file used on Android and iOS into memory.
 */
export async function initializeDatabase(): Promise<SQLJsDatabase<typeof schema>> {
  if (drizzleInstance) {
    return drizzleInstance;
  }

  // 1. Fetch the bundled surayt.db asset
  const asset = Asset.fromModule(require("../../assets/database/surayt.db"));
  await asset.downloadAsync();
  const dbUri = asset.localUri || asset.uri;

  if (!dbUri) {
    throw new Error("Failed to load bundled surayt.db asset on web.");
  }

  // 2. Download database bytes and matching sql.js WebAssembly binary in parallel
  const sqlJsVersion: string = require("sql.js/package.json").version;
  const wasmUrl = `https://cdn.jsdelivr.net/npm/sql.js@${sqlJsVersion}/dist/sql-wasm.wasm`;
  const [dbResponse, wasmResponse] = await Promise.all([fetch(dbUri), fetch(wasmUrl)]);

  if (!dbResponse.ok) {
    throw new Error(`Failed to download surayt.db: HTTP status ${dbResponse.status}`);
  }
  if (!wasmResponse.ok) {
    throw new Error(`Failed to download sql-wasm.wasm: HTTP status ${wasmResponse.status}`);
  }

  const [dbBuffer, wasmBinary] = await Promise.all([
    dbResponse.arrayBuffer(),
    wasmResponse.arrayBuffer(),
  ]);

  // 3. Initialize sql.js WebAssembly with downloaded binary (avoids Metro MIME-type issues)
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

  // Ensure exam & study milestone tables exist on web as well
  sqlJsDbInstance.exec(`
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
