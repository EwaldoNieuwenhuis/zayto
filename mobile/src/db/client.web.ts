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
 * Normaliseert query parameters voor sql.js (bijv. booleans naar 0/1).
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
 * Initialiseert de SQLite database in de browser via sql.js (WebAssembly).
 * Laadt exact hetzelfde gebundelde surayt.db bestand als op Android en iOS.
 */
export async function initializeDatabase(): Promise<SQLJsDatabase<typeof schema>> {
  if (drizzleInstance) {
    return drizzleInstance;
  }

  // 1. Haal de gebundelde surayt.db asset op
  const asset = Asset.fromModule(require("../../assets/database/surayt.db"));
  await asset.downloadAsync();
  const dbUri = asset.localUri || asset.uri;

  if (!dbUri) {
    throw new Error("Kon gebundelde surayt.db asset niet laden op het web.");
  }

  // 2. Download parallel de database data en de exact passende WebAssembly binary voor de geïnstalleerde sql.js versie
  const sqlJsVersion: string = require("sql.js/package.json").version;
  const wasmUrl = `https://cdn.jsdelivr.net/npm/sql.js@${sqlJsVersion}/dist/sql-wasm.wasm`;
  const [dbResponse, wasmResponse] = await Promise.all([
    fetch(dbUri),
    fetch(wasmUrl),
  ]);

  if (!dbResponse.ok) {
    throw new Error(`Fout bij downloaden van surayt.db: HTTP status ${dbResponse.status}`);
  }
  if (!wasmResponse.ok) {
    throw new Error(`Fout bij downloaden van sql-wasm.wasm: HTTP status ${wasmResponse.status}`);
  }

  const [dbBuffer, wasmBinary] = await Promise.all([
    dbResponse.arrayBuffer(),
    wasmResponse.arrayBuffer(),
  ]);

  // 3. Initialiseer sql.js WebAssembly met de gedownloade binary (voorkomt Metro MIME-type fouten)
  const SQL = await initSqlJs({ wasmBinary });

  sqlJsDbInstance = new SQL.Database(new Uint8Array(dbBuffer));

  // 4. Bouw de synchrone adapter die compatibel is met expo-sqlite's SQLiteDatabase interface
  rawSqliteAdapter = {
    getAllSync<T = any>(query: string, params: any[] = []): T[] {
      if (!sqlJsDbInstance) {
        throw new Error("SQLite instance is nog niet geïnitialiseerd.");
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
        throw new Error("SQLite instance is nog niet geïnitialiseerd.");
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
        throw new Error("SQLite instance is nog niet geïnitialiseerd.");
      }
      sqlJsDbInstance.exec(sql);
    },

    runSync(sql: string, params: any[] = []): { changes: number; lastInsertRowId: number } {
      if (!sqlJsDbInstance) {
        throw new Error("SQLite instance is nog niet geïnitialiseerd.");
      }
      const cleanParams = normalizeParams(params);
      sqlJsDbInstance.run(sql, cleanParams);
      return {
        changes: sqlJsDbInstance.getRowsModified(),
        lastInsertRowId: 0,
      };
    },
  };

  // Zorg dat exam-tabellen ook op web altijd bestaan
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
  `);

  // 5. Initialiseer Drizzle ORM met de sql.js driver
  drizzleInstance = drizzle(sqlJsDbInstance, { schema });
  return drizzleInstance;
}

export function getDb(): SQLJsDatabase<typeof schema> {
  if (!drizzleInstance) {
    throw new Error("Database is nog niet geïnitialiseerd. Roep eerst initializeDatabase() aan.");
  }
  return drizzleInstance;
}

export function getRawSqlite(): RawSqliteSyncAdapter {
  if (!rawSqliteAdapter) {
    throw new Error("SQLite instance is nog niet geïnitialiseerd.");
  }
  return rawSqliteAdapter;
}
