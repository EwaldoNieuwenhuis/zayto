import { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import { getDb } from "../../../db/client";
import * as schema from "../../../db/schema";

export type SuraytDrizzleDb = BaseSQLiteDatabase<"sync", any, typeof schema>;

/**
 * Abstracte basisklasse voor alle Drizzle ORM Repositories.
 * Ondersteunt dependency injection van een in-memory sql.js Drizzle DB in tests
 * en valt in productie automatisch terug op de actieve app-database.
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
