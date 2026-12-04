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

async function openPglite(dataDir?: string): Promise<Db> {
  if (dataDir) mkdirSync(dataDir, { recursive: true });
  const client = dataDir ? new PGlite(dataDir) : new PGlite();
  const db = drizzlePglite(client, { schema }) as unknown as Db;
  await migrateDb(db, "pglite");
  if ((await db.$count(schema.devices)) === 0) {
    const { seedDatabase } = await import("./seed");
    await seedDatabase(db);
  }
  return db;
}

/**
 * Driver settings for Supabase's transaction pooler (Supavisor, port 6543):
 * - prepare: false — the pooler hands each transaction to any server connection, so named statements cannot be reused.
 * - max_pipeline: 1 — the pooler stalls on queries pipelined on one connection; with more concurrent queries than
 *   connections the driver would pipeline, and the page never finishes. One query in flight per connection; extra queries queue.
 * - idle_timeout — close idle sockets before the pooler, or a suspended serverless function, silently drops them.
 */
export function postgresOptions() {
  return { prepare: false, max: 5, max_pipeline: 1, idle_timeout: 20, connect_timeout: 10 } as const;
}

async function connect(): Promise<Db> {
  const mode = dbMode();
  if (mode === "postgres") {
    const client = postgres(process.env.DATABASE_URL!, postgresOptions());
    return drizzlePostgres(client, { schema }) as unknown as Db;
  }
  if (mode === "pglite-memory") return openPglite();
  // Runtime-only path (configurable), excluded from build-time file tracing.
  return openPglite(path.resolve(/*turbopackIgnore: true*/ process.env.PGLITE_DIR || "./.data/pglite"));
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

/** Fresh, isolated in-memory database for tests: migrated and seeded. */
export async function createTestDb(): Promise<Db> {
  return openPglite();
}
