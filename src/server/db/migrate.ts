import path from "node:path";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { migrate as migratePostgres } from "drizzle-orm/postgres-js/migrator";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { Db } from "./client";

export const MIGRATIONS_FOLDER = path.join(process.cwd(), "drizzle");

/** Apply pending SQL migrations from ./drizzle. Idempotent (drizzle tracks applied migrations). */
export async function migrateDb(db: Db, driver: "pglite" | "postgres"): Promise<void> {
  if (driver === "pglite") {
    await migratePglite(db as unknown as PgliteDatabase<Record<string, unknown>>, { migrationsFolder: MIGRATIONS_FOLDER });
  } else {
    await migratePostgres(db as unknown as PostgresJsDatabase<Record<string, unknown>>, { migrationsFolder: MIGRATIONS_FOLDER });
  }
}
