import { and, count, eq } from "drizzle-orm";
import { beforeAll, describe, expect, test, vi } from "vitest";
import { CompareError } from "@/engine/compare";
import { scoredFieldsChanged } from "@/engine/spec-fields";
import { createTestDb, type Db } from "@/server/db/client";
import { activityLog, certificates, devices, evaluations, evidence } from "@/server/db/schema";
import { ValidationError } from "@/server/errors";
import { compareBySlugs } from "@/server/services/analysis";
import { addEvidence, createDevice, listCatalogue, setDeviceArchived, updateDevice } from "@/server/services/catalogue";
import { issueCertificate, verifyCertificateByCode } from "@/server/services/certificates";
import { getDashboard } from "@/server/services/dashboard";
import { getDevice, listDevices } from "@/server/services/devices";
import { slugify } from "@/lib/format";
import { deviceInputSchema, evidenceInputSchema } from "@/server/validation";
import { addStaff } from "../fixtures/staff";
import { deviceInput } from "../fixtures/device-input";
import { activateVariant } from "../fixtures/frameworks";
import * as frameworksModule from "@/server/services/frameworks";
import * as evaluationsModule from "@/server/services/evaluations";

describe("catalogue service", () => {
  let db: Db;
  let actor: Awaited<ReturnType<typeof addStaff>>["staff"];
  beforeAll(async () => {
    db = await createTestDb();
    actor = (await addStaff(db, { username: "cataloguer" })).staff;
  });

  test("slugify lower-cases, collapses runs and caps at 80", () => {
    expect(slugify("  Acme & Sons, Ltd.  ")).toBe("acme-sons-ltd");
    expect(slugify("a".repeat(100))).toHaveLength(80);
  });

  test("scoredFieldsChanged lists changed keys in field order", async () => {
    const dev = await createDevice(db, actor, { ...deviceInput({ name: "Snap Probe" }), slug: "snap-probe" });
    const snap = (await getDevice(db, dev.slug))!.spec;
    expect(scoredFieldsChanged(snap, snap)).toEqual([]);
    expect(scoredFieldsChanged({ ...snap, npuTops: 10, category: "ai_desktop" }, snap)).toEqual(["category", "npuTops"]);
    expect(scoredFieldsChanged({ ...snap, npuTops: null }, { ...snap, npuTops: null })).toEqual([]);
  });

  test("creating a device evaluates it and lists it publicly", async () => {
    const made = await createDevice(db, actor, { ...deviceInput(), slug: "acme-probook-14" });
    expect(made.slug).toBe("acme-probook-14");
    expect(made.evaluation.total).toBeGreaterThan(0);
    const listed = (await listDevices(db)).find((d) => d.slug === "acme-probook-14");
    expect(listed?.score).toBe(made.evaluation.total);
    const detail = (await getDevice(db, "acme-probook-14"))!;
    expect(detail.evidence).toHaveLength(1);
    expect(detail.evidence[0]).toMatchObject({ type: "spec_sheet", status: "submitted", issuer: "Acme Computing", url: "https://acme.example/spec", demo: false });
    const log = await db.select().from(activityLog).where(eq(activityLog.deviceId, detail.id));
    expect(log.map((l) => l.text)).toContain("Added Acme Probook 14");
    expect(log.find((l) => l.kind === "device")?.actorId).toBe(actor.id);
  });

  test("a new vendor reuses an existing vendor with the same slug", async () => {
    await createDevice(db, actor, { ...deviceInput({ name: "Acme Probook 16", vendor: { name: "Acme  Computing" } }), slug: "acme-probook-16" });
    const a = await getDevice(db, "acme-probook-14");
    const b = await getDevice(db, "acme-probook-16");
    expect(b?.vendor).toBe(a?.vendor);
  });

  test("a duplicate slug is refused naming the device that has it", async () => {
    await expect(createDevice(db, actor, { ...deviceInput({ name: "Other" }), slug: "acme-probook-14" })).rejects.toThrow(
      new ValidationError("The address acme-probook-14 is already used by Acme Probook 14."),
    );
  });

  test("a slug taken between the check and the insert is the same clear error", async () => {
    const [{ id: _id, ...template }] = await db.select().from(devices).limit(1);
    void _id;
    const real = db.transaction.bind(db);
    const spy = vi.spyOn(db, "transaction").mockImplementationOnce((fn, cfg) =>
      real((tx) => {
        const racing = new Proxy(tx, {
          get(target, prop, recv) {
            if (prop !== "insert") return Reflect.get(target, prop, recv);
            return (table: unknown) => {
              const builder = (target.insert as (t: unknown) => { values: (v: unknown) => { onConflictDoNothing: (o: unknown) => { returning: () => Promise<unknown> } } })(table);
              if (table !== devices) return builder;
              return {
                values: (v: unknown) => {
                  const q = builder.values(v);
                  return {
                    onConflictDoNothing: (o: unknown) => ({
                      returning: async () => {
                        // A rival request takes the address after our check and before our insert.
                        await target.insert(devices).values({ ...template, slug: "raced-slug", name: "Rival Device" });
                        return q.onConflictDoNothing(o).returning();
                      },
                    }),
                  };
                },
              };
            };
          },
        });
        return fn(racing as typeof tx);
      }, cfg),
    );
    try {
      await expect(createDevice(db, actor, { ...deviceInput({ name: "Racer" }), slug: "raced-slug" })).rejects.toThrow(
        new ValidationError("The address raced-slug is already used by Rival Device."),
      );
    } finally {
      spy.mockRestore();
    }
  });

  test("only http and https links are accepted", () => {
    expect(() => deviceInput({}, { sourceUrls: ["javascript:alert(1)"] })).toThrow();
    expect(() => deviceInput({ priceSourceUrl: "data:text/html,hi" })).toThrow();
    expect(() => deviceInput({ vendor: { name: "X", website: "ftp://x.example" } })).toThrow();
    expect(() => evidenceInputSchema.parse({ type: "spec_sheet", url: "javascript:alert(1)" })).toThrow();
    expect(() => evidenceInputSchema.parse({ type: "spec_sheet", url: "data:text/html,hi" })).toThrow();
    expect(evidenceInputSchema.parse({ type: "spec_sheet", url: "https://ok.example/a" }).url).toBe("https://ok.example/a");
  });

  test("the price date is a YYYY-MM month", () => {
    expect(() => deviceInput({ priceDate: "June 2025" })).toThrow();
    expect(() => deviceInput({ priceDate: "2025-13" })).toThrow();
    expect(deviceInput({ priceDate: "2025-06" }).priceDate).toBe("2025-06");
  });

  test("a malformed slug is refused", async () => {
    await expect(createDevice(db, actor, { ...deviceInput(), slug: "Bad Slug" })).rejects.toThrow(ValidationError);
  });

  test("sources are required", () => {
    expect(() => deviceInput({}, { sourceUrls: [] })).toThrow();
  });

  test("editing price or summary does not re-evaluate; editing npuTops does, reporting before and after", async () => {
    const before = (await getDevice(db, "acme-probook-14"))!;
    const evalsBefore = before.evaluation!.id;
    const cheap = await updateDevice(db, actor, "acme-probook-14", deviceInput({ priceUsd: 999, summary: "New summary." }));
    expect(cheap).toEqual({ scoredChange: false, before: null, after: null });
    const mid = (await getDevice(db, "acme-probook-14"))!;
    expect(mid.priceUsd).toBe(999);
    expect(mid.evaluation!.id).toBe(evalsBefore);

    const scored = await updateDevice(db, actor, "acme-probook-14", deviceInput({ priceUsd: 999 }, { npuTops: 5 }));
    expect(scored.scoredChange).toBe(true);
    expect(scored.before?.score).toBe(before.score);
    expect(scored.after!.score).toBeLessThan(scored.before!.score);
    const after = (await getDevice(db, "acme-probook-14"))!;
    expect(after.evaluation!.id).not.toBe(evalsBefore);
    expect(after.spec.npuTops).toBe(5);
    const texts = (await db.select().from(activityLog).where(eq(activityLog.deviceId, before.id))).map((l) => l.text);
    expect(texts).toContain("Edited Acme Probook 14");
    expect(texts).toContain(`Edited Acme Probook 14 (re-scored ${scored.before!.score.toFixed(1)} → ${scored.after!.score.toFixed(1)})`);
  });

  test("archived devices leave the catalogue, compare and procurement but their page data and certificates stay", async () => {
    const slug = "hp-elitebook-x-g1a-14";
    const issued = await issueCertificate(db, slug, { actorId: actor.id });
    const overviewBefore = await getDashboard(db);
    await setDeviceArchived(db, actor, slug, true);
    const overviewAfter = await getDashboard(db);
    expect(overviewAfter.deviceCount).toBe(overviewBefore.deviceCount - 1);
    const total = (o: typeof overviewBefore) => Object.values(o.gradeDistribution).reduce((a, b) => a + b, 0);
    expect(total(overviewAfter)).toBe(total(overviewBefore) - 1);
    expect(overviewAfter.evaluatedCount).toBe(overviewBefore.evaluatedCount - 1);
    expect((await listDevices(db)).some((d) => d.slug === slug)).toBe(false);
    expect((await listCatalogue(db, {})).some((d) => d.slug === slug)).toBe(false);
    const all = await listCatalogue(db, { includeArchived: true });
    expect(all.find((d) => d.slug === slug)?.archived).toBe(true);
    expect(all.find((d) => d.slug === "acme-probook-14")?.archived).toBe(false);
    await expect(compareBySlugs(db, [slug, "acme-probook-14"])).rejects.toThrow(CompareError);
    await expect(compareBySlugs(db, [slug, "acme-probook-14"])).rejects.toThrow(/Unknown device/);
    const detail = await getDevice(db, slug);
    expect(detail?.archivedAt).toEqual(expect.any(String));
    expect(detail?.certificate?.code).toBe(issued.code);
    expect((await verifyCertificateByCode(db, issued.code)).state).toBe("valid");
    expect(await db.select().from(certificates).where(eq(certificates.code, issued.code))).toHaveLength(1);
    const [row] = await db.select().from(devices).where(eq(devices.slug, slug));
    const log = (await db.select().from(activityLog).where(eq(activityLog.deviceId, row.id))).map((l) => l.text);
    expect(log).toContain(`Archived ${row.name}`);
  });

  test("restore brings it back", async () => {
    const slug = "hp-elitebook-x-g1a-14";
    await setDeviceArchived(db, actor, slug, false);
    expect((await listDevices(db)).some((d) => d.slug === slug)).toBe(true);
    expect((await getDevice(db, slug))?.archivedAt).toBeNull();
    await expect(compareBySlugs(db, [slug, "acme-probook-14"])).resolves.toBeDefined();
  });

  test("archiving an unknown device is not found", async () => {
    await expect(setDeviceArchived(db, actor, "nope", true)).rejects.toThrow(/not found/i);
  });

  test("added evidence is submitted and re-grades the device", async () => {
    const before = (await getDevice(db, "acme-probook-16"))!;
    const { evidence: row, reevaluation } = await addEvidence(db, actor, "acme-probook-16", { type: "npu_benchmark", url: "https://lab.example/r", sha256: "A".repeat(64) });
    expect(row).toMatchObject({ type: "npu_benchmark", status: "submitted", title: "Independent NPU benchmark report" });
    expect(reevaluation.evaluation.id).not.toBe(before.evaluation!.id);
    const stored = await db.select().from(evidence).where(eq(evidence.id, row.id));
    expect(stored[0].sha256).toBe("A".repeat(64));
    const log = (await db.select().from(activityLog).where(eq(activityLog.deviceId, before.id))).filter((l) => l.kind === "evidence");
    expect(log.map((l) => l.text)).toContain("Added Independent NPU benchmark report for Acme Probook 16");
  });

  test("evidence input rejects a bad sha256", async () => {
    await expect(addEvidence(db, actor, "acme-probook-16", { type: "npu_benchmark", sha256: "xyz" })).rejects.toThrow();
  });

  test("the schema keeps the full spec shape", () => {
    expect(deviceInputSchema.shape.spec.shape.sourceUrls).toBeDefined();
  });
});

const raiseGold = (d: { grades: { key: string; minScore: number }[] }) => {
  d.grades.find((g) => g.key === "platinum")!.minScore = 99;
  d.grades.find((g) => g.key === "gold")!.minScore = 95;
};

async function latestEvaluation(db: Db, slug: string) {
  const [row] = await db
    .select({ frameworkId: evaluations.frameworkId })
    .from(evaluations)
    .innerJoin(devices, eq(devices.id, evaluations.deviceId))
    .where(and(eq(devices.slug, slug), eq(evaluations.status, "completed")));
  return row;
}

describe("the active version and catalogue writes", () => {
  const SLUG = "dell-latitude-7455";

  test("restoring a device archived before a publish re-scores it under the active version", async () => {
    const db = await createTestDb();
    const actor = (await addStaff(db, { username: "restorer" })).staff;
    await setDeviceArchived(db, actor, SLUG, true);
    await activateVariant(db, "1.1", raiseGold);
    const active = await frameworksModule.getActiveFramework(db);
    expect((await latestEvaluation(db, SLUG)).frameworkId).not.toBe(active.id);

    await setDeviceArchived(db, actor, SLUG, false);
    expect((await latestEvaluation(db, SLUG)).frameworkId).toBe(active.id);
    expect((await listDevices(db)).find((d) => d.slug === SLUG)?.score).toEqual(expect.any(Number));
  });

  test("restoring a device already scored under the active version does not re-score it", async () => {
    const db = await createTestDb();
    const actor = (await addStaff(db, { username: "restorer" })).staff;
    await setDeviceArchived(db, actor, SLUG, true);
    const before = (await db.select({ n: count() }).from(evaluations))[0].n;
    await setDeviceArchived(db, actor, SLUG, false);
    expect((await db.select({ n: count() }).from(evaluations))[0].n).toBe(before);
  });

  // A publish takes the active version's row lock to retire it. Holding a share lock on that row
  // first makes a concurrent publish wait for this write (and then see the device), or makes this
  // write wait for the publish (and then score under the new version). PGlite has one connection,
  // so these tests pin the order of the steps rather than racing two transactions.
  test("restoring takes the active-version lock inside its transaction before re-scoring", async () => {
    const db = await createTestDb();
    const actor = (await addStaff(db, { username: "restorer" })).staff;
    await setDeviceArchived(db, actor, SLUG, true);
    await activateVariant(db, "1.1", raiseGold);
    const steps: string[] = [];
    const realLock = frameworksModule.lockActiveFramework;
    const realRun = evaluationsModule.runEvaluation;
    const lock = vi.spyOn(frameworksModule, "lockActiveFramework").mockImplementation(async (tx) => {
      steps.push(tx === db ? "lock outside a transaction" : "lock");
      return realLock(tx);
    });
    const run = vi.spyOn(evaluationsModule, "runEvaluation").mockImplementation(async (...args) => {
      steps.push("evaluate");
      return realRun(...args);
    });
    try {
      await setDeviceArchived(db, actor, SLUG, false);
    } finally {
      lock.mockRestore();
      run.mockRestore();
    }
    expect(steps).toEqual(["lock", "evaluate"]);
  });

  test("creating a device takes the active-version lock before the device exists", async () => {
    const db = await createTestDb();
    const actor = (await addStaff(db, { username: "creator" })).staff;
    const seen: (string | undefined)[] = [];
    const realLock = frameworksModule.lockActiveFramework;
    const lock = vi.spyOn(frameworksModule, "lockActiveFramework").mockImplementation(async (tx) => {
      const [row] = await tx.select({ slug: devices.slug }).from(devices).where(eq(devices.slug, "locked-probe"));
      seen.push(tx === db ? "outside a transaction" : (row?.slug ?? "not yet"));
      return realLock(tx);
    });
    try {
      await createDevice(db, actor, { ...deviceInput({ name: "Locked Probe" }), slug: "locked-probe" });
    } finally {
      lock.mockRestore();
    }
    expect(seen).toEqual(["not yet"]);
  });
});

describe("lockActiveFramework", () => {
  test("re-reads when the locked read finds no active row because a publish just committed", async () => {
    const db = await createTestDb();
    // Under READ COMMITTED a FOR SHARE that waited on a publish re-checks the retired row, drops it,
    // and never saw the new one: the first read comes back empty.
    const empty = { from: () => empty, where: () => empty, limit: () => empty, for: () => Promise.resolve([]) };
    const spy = vi.spyOn(db, "select").mockImplementationOnce((() => empty) as unknown as typeof db.select);
    try {
      const row = await frameworksModule.lockActiveFramework(db);
      expect(row.status).toBe("active");
      expect(spy).toHaveBeenCalledTimes(2);
    } finally {
      spy.mockRestore();
    }
  });
});
