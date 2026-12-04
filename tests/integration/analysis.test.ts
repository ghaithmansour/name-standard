import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, test } from "vitest";
import { CompareError } from "@/engine/compare";
import { createTestDb, type Db } from "@/server/db/client";
import * as schema from "@/server/db/schema";
import { analyzeProcurementRequest, compareBySlugs, loadCandidates, recommendForProfile } from "@/server/services/analysis";

describe("analysis services", () => {
  let db: Db;
  beforeAll(async () => {
    db = await createTestDb();
  });

  test("loads every device as a candidate with its OS family", async () => {
    const all = await loadCandidates(db);
    expect(all.length).toBeGreaterThanOrEqual(10);
    expect(all.find((c) => c.slug === "apple-macbook-air-13-m4")!.os).toBe("macos");
    expect(all.find((c) => c.slug === "hp-elitebook-x-g1a-14")!.os).toBe("windows");
    expect(await loadCandidates(db, ["hp-elitebook-x-g1a-14"])).toHaveLength(1);
  });

  test("compares four seeded devices", async () => {
    const c = await compareBySlugs(db, ["hp-elitebook-x-g1a-14", "lenovo-thinkpad-p14s-gen6-amd", "apple-macbook-pro-14-m4-pro", "dell-latitude-7455"]);
    expect(c.devices).toHaveLength(4);
    expect(c.rows.length).toBeGreaterThanOrEqual(15);
    expect(c.devices[0].slug).toBe("hp-elitebook-x-g1a-14");
  });

  test("an unknown slug is a CompareError", async () => {
    await expect(compareBySlugs(db, ["hp-elitebook-x-g1a-14", "nope"])).rejects.toThrow(CompareError);
  });

  test("a government profile requiring Gold excludes everything below Gold and records the run", async () => {
    const before = await db.$count(schema.recommendationRuns);
    const r = await recommendForProfile(db, { orgType: "government", fleetSize: 2000, workloads: ["secure_operations"], requirements: {}, minGrade: "gold" });
    for (const x of r.ranked) expect(["gold", "platinum"]).toContain(r.devices[x.slug].grade);
    expect(r.ranked.length).toBeGreaterThanOrEqual(1);
    expect(r.excluded.length).toBeGreaterThan(0);
    expect(await db.$count(schema.recommendationRuns)).toBe(before + 1);
  });

  test("analyzes and stores a procurement request", async () => {
    const r = await analyzeProcurementRequest(db, {
      title: "Ministry laptop refresh",
      organization: "Demo ministry",
      orgType: "government",
      quantity: 50,
      budgetUsd: 100000,
      horizonYears: 4,
      requirements: {},
      extendedWarranty: true,
    });
    const values = r.lines.map((l) => l.valueIndex);
    expect(values).toEqual([...values].sort((a, b) => b - a));
    const [stored] = await db.select().from(schema.procurementRequests).where(eq(schema.procurementRequests.id, r.id));
    expect(stored).toMatchObject({ title: "Ministry laptop refresh", quantity: 50, budgetUsd: 100000 });
  });
});
