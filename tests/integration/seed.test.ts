import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, test } from "vitest";
import { frameworkChecksum, NSF_1_0 } from "@/engine/frameworks/nsf-1.0";
import { createTestDb, type Db } from "@/server/db/client";
import * as schema from "@/server/db/schema";
import { resetDemoData } from "@/server/db/seed";

describe("seed data", () => {
  let db: Db;
  beforeAll(async () => {
    db = await createTestDb();
  });

  test("holds 10–20 real devices, each with sourced specs and a completed evaluation", async () => {
    const count = await db.$count(schema.devices);
    expect(count).toBeGreaterThanOrEqual(10);
    expect(count).toBeLessThanOrEqual(20);
    const specs = await db.select().from(schema.deviceSpecs);
    expect(specs).toHaveLength(count);
    expect(specs.every((s) => s.sourceUrls.length > 0)).toBe(true);
    const completed = await db.select().from(schema.evaluations).where(eq(schema.evaluations.status, "completed"));
    expect(completed).toHaveLength(count);
  });

  test("covers at least four different awarded grades and one device held below its score band", async () => {
    const evals = await db.select().from(schema.evaluations).where(eq(schema.evaluations.status, "completed"));
    expect(new Set(evals.map((e) => e.awardedGrade)).size).toBeGreaterThanOrEqual(4);
    expect(evals.some((e) => e.scoreBand !== e.awardedGrade)).toBe(true);
  });

  test("has exactly one active framework, NSF 1.0, with a matching checksum", async () => {
    const active = await db.select().from(schema.frameworks).where(eq(schema.frameworks.status, "active"));
    expect(active).toHaveLength(1);
    expect(active[0]).toMatchObject({ code: "NSF", version: "1.0", checksum: frameworkChecksum(NSF_1_0) });
  });

  test("every device has three evidence items and demo items are labelled", async () => {
    const ev = await db.select().from(schema.evidence);
    expect(ev).toHaveLength((await db.$count(schema.devices)) * 3);
    expect(ev.filter((e) => e.demo).every((e) => e.title.startsWith("Demo evidence"))).toBe(true);
  });

  test("resetDemoData restores the seed state", async () => {
    const before = await db.$count(schema.devices);
    const [first] = await db.select().from(schema.devices).limit(1);
    await db.delete(schema.devices).where(eq(schema.devices.id, first.id));
    expect(await db.$count(schema.devices)).toBe(before - 1);
    await resetDemoData(db);
    expect(await db.$count(schema.devices)).toBe(before);
    expect(await db.$count(schema.evaluations)).toBe(before);
  });
});
