import { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import { getDb } from "../../../db/client";
import * as schema from "../../../db/schema";

export type SuraytDrizzleDb = BaseSQLiteDatabase<"sync", any, typeof schema>;

/**
 * Abstract base class for all Drizzle ORM repositories.
 * Supports dependency injection of an in-memory sql.js Drizzle DB in tests
 * and falls back to the active app database in production.
 */
export abstract class BaseRepository {
  private readonly injectedDb?: SuraytDrizzleDb;

  constructor(db?: SuraytDrizzleDb) {
    this.injectedDb = db;
  }

  protected get db(): SuraytDrizzleDb {
    return (this.injectedDb ?? (getDb() as unknown as SuraytDrizzleDb));
  }
}
