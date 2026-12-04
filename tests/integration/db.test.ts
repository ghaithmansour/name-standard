import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { beforeAll, describe, expect, test } from "vitest";
import { migrateDb, type Db } from "@/server/db/client";
import * as schema from "@/server/db/schema";

describe("database migrations", () => {
  let db: Db;

  beforeAll(async () => {
    db = drizzle(new PGlite(), { schema }) as unknown as Db;
    await migrateDb(db, "pglite");
  });

  test("a freshly migrated database has every table and no devices", async () => {
    const tables = await db.execute<{ table_name: string }>(
      sql`select table_name from information_schema.tables where table_schema = 'public' order by table_name`,
    );
    const names = (tables as unknown as { rows: { table_name: string }[] }).rows.map((r) => r.table_name);
    expect(names).toEqual(expect.arrayContaining(["devices", "device_specs", "evaluations", "certificates", "evidence", "frameworks"]));
    expect(await db.$count(schema.devices)).toBe(0);
  });

  test("device slugs are unique", async () => {
    const [vendor] = await db.insert(schema.vendors).values({ slug: "acme", name: "Acme" }).returning();
    const row = { vendorId: vendor.id, slug: "dup", name: "Dup", model: "Dup", category: "ai_laptop" as const, releaseYear: 2025, os: "Windows 11 Pro", priceUsd: 1, priceDate: "2026-01" };
    await db.insert(schema.devices).values(row);
    await expect(db.insert(schema.devices).values(row)).rejects.toThrow();
  });

  test("migrating twice is a no-op", async () => {
    await expect(migrateDb(db, "pglite")).resolves.toBeUndefined();
  });
});
