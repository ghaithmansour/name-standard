import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { beforeAll, describe, expect, test } from "vitest";
import { createTestDb, migrateDb, type Db } from "@/server/db/client";
import { resetDemoData } from "@/server/db/seed";
import { SEED_DEVICES } from "@/server/db/seed/devices.data";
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

describe("staff admin schema", () => {
  let db: Db;

  beforeAll(async () => {
    db = await createTestDb();
  });

  const fwRow = (version: string) => ({
    code: "NSF",
    version,
    name: "Draft",
    status: "draft" as const,
    definition: {} as never,
    checksum: "x",
  });

  test("only one framework draft can exist", async () => {
    await db.insert(schema.frameworks).values(fwRow("9.1"));
    await expect(db.insert(schema.frameworks).values(fwRow("9.2"))).rejects.toThrow();
  });

  test("staff usernames are unique", async () => {
    const row = { username: "ada", displayName: "Ada", passwordHash: "h" };
    await db.insert(schema.staffUsers).values(row);
    await expect(db.insert(schema.staffUsers).values(row)).rejects.toThrow();
  });

  test("demo reset keeps staff accounts and sessions", async () => {
    const [user] = await db.insert(schema.staffUsers).values({ username: "grace", displayName: "Grace", passwordHash: "h" }).returning();
    await db.insert(schema.staffSessions).values({ tokenHash: "t1", userId: user.id, expiresAt: new Date(Date.now() + 1000) });
    const users = await db.$count(schema.staffUsers);
    const sessions = await db.$count(schema.staffSessions);
    await resetDemoData(db);
    expect(await db.$count(schema.staffUsers)).toBe(users);
    expect(await db.$count(schema.staffSessions)).toBe(sessions);
    expect(await db.$count(schema.devices)).toBe(SEED_DEVICES.length);
  });

  test("seeded framework has a publishedAt", async () => {
    const [fw] = await db.select().from(schema.frameworks).where(sql`status = 'active'`);
    expect(fw.publishedAt).toBeInstanceOf(Date);
  });
});
