import { mkdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { migrateDb } from "./migrate";
import * as schema from "./schema";

export { migrateDb };

/** Driver-neutral database handle used by every service. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export type DbMode = "postgres" | "pglite-file" | "pglite-memory";

/**
 * - DATABASE_URL set → Postgres (Supabase). Migrations and seed are run explicitly (npm run db:migrate / db:seed).
 * - PGLITE_DIR="memory", or running on Vercel without DATABASE_URL → in-memory PGlite (resets on cold start).
 * - Otherwise → PGlite persisted at PGLITE_DIR (default ./.data/pglite).
 */
export function dbMode(): DbMode {
  if (process.env.DATABASE_URL) return "postgres";
  if (process.env.PGLITE_DIR === "memory" || process.env.VERCEL) return "pglite-memory";
  return "pglite-file";
}

type EmptyHook = (db: Db) => Promise<void>;
let onEmptyDatabase: EmptyHook | null = null;

/** Registered by the seed module so a fresh embedded database fills itself on first use. */
export function setEmptyDatabaseHook(hook: EmptyHook) {
  onEmptyDatabase = hook;
}

async function openPglite(dataDir?: string): Promise<Db> {
  if (dataDir) mkdirSync(dataDir, { recursive: true });
  const client = dataDir ? new PGlite(dataDir) : new PGlite();
  const db = drizzlePglite(client, { schema }) as unknown as Db;
  await migrateDb(db, "pglite");
  if (onEmptyDatabase && (await db.$count(schema.devices)) === 0) await onEmptyDatabase(db);
  return db;
}

async function connect(): Promise<Db> {
  const mode = dbMode();
  if (mode === "postgres") {
    // prepare:false — required by Supabase's transaction pooler (PgBouncer).
    const client = postgres(process.env.DATABASE_URL!, { prepare: false, max: 5 });
    return drizzlePostgres(client, { schema }) as unknown as Db;
  }
  if (mode === "pglite-memory") return openPglite();
  return openPglite(path.resolve(process.env.PGLITE_DIR || "./.data/pglite"));
}

const globalForDb = globalThis as unknown as { __nameStandardDb?: Promise<Db> };

/** Process-wide singleton (survives Next.js dev hot reloads). */
export function getDb(): Promise<Db> {
  if (!globalForDb.__nameStandardDb) {
    globalForDb.__nameStandardDb = connect().catch((err) => {
      globalForDb.__nameStandardDb = undefined;
      throw err;
    });
  }
  return globalForDb.__nameStandardDb;
}

/** Fresh, isolated in-memory database for tests: migrated and (when the hook is registered) seeded. */
export async function createTestDb(): Promise<Db> {
  return openPglite();
}
