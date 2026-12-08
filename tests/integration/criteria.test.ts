import { and, count, eq, isNull } from "drizzle-orm";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createTestDb, type Db } from "@/server/db/client";
import * as schema from "@/server/db/schema";
import { DraftExistsError, NotFoundError, ValidationError } from "@/server/errors";
import { getDevice } from "@/server/services/devices";
import { updateEvidence } from "@/server/services/evidence";
import * as frameworksModule from "@/server/services/frameworks";
import * as evaluationsModule from "@/server/services/evaluations";
import { issueCertificate } from "@/server/services/certificates";
import { createDraft, discardDraft, getDraft, gradeChangeSummary, listFrameworks, previewCountsText, previewDraft, publishDraft, saveDraft } from "@/server/services/criteria";
import { listPublicActivity } from "@/server/services/dashboard";
import { createStaff, signIn } from "@/server/auth/staff";
import { addStaff } from "../fixtures/staff";
import type { Staff } from "@/server/auth/staff";
import type { FrameworkDefinition } from "@/engine/types";

const STORY = "hp-elitebook-x-g1a-14";

let db: Db;
let actor: Staff;
beforeEach(async () => {
  db = await createTestDb();
  actor = (await addStaff(db, { username: "criteria-user" })).staff;
});

async function draftWith(mutate: (d: FrameworkDefinition) => void) {
  const { id, definition } = await createDraft(db, actor);
  const next = structuredClone(definition);
  mutate(next);
  await saveDraft(db, actor, next);
  return { id, definition: next };
}
const raiseGold = (d: FrameworkDefinition) => {
  // Platinum moves up too: each grade's minimum must stay below the grade above it.
  d.grades.find((g) => g.key === "platinum")!.minScore = 99;
  d.grades.find((g) => g.key === "gold")!.minScore = 95;
};
const evalCount = async () => (await db.select({ n: count() }).from(schema.evaluations))[0].n;

describe("criteria drafts", () => {
  test("a draft starts as a copy of the active version with the next version label", async () => {
    const { id, definition } = await createDraft(db, actor);
    expect(definition.version).toBe("1.1");
    expect(definition.code).toBe("NSF");
    const list = await listFrameworks(db);
    expect(list.map((f) => f.status)).toEqual(["draft", "active"]);
    expect((await getDraft(db))!.id).toBe(id);
    const logs = await db.select().from(schema.activityLog).where(eq(schema.activityLog.actorId, actor.id));
    expect(logs.map((l) => l.text)).toContain("Started draft v1.1");
  });

  test("only one draft at a time", async () => {
    await createDraft(db, actor);
    await expect(createDraft(db, actor)).rejects.toThrow("A draft already exists. Open it or discard it first.");
    await expect(createDraft(db, actor)).rejects.toBeInstanceOf(DraftExistsError);
  });

  test("a second draft started at the same moment is a clear conflict, not a server error", async () => {
    // The other click's insert lands between this request's check and its own insert.
    const real = db.transaction.bind(db);
    const spy = vi.spyOn(db, "transaction").mockImplementationOnce(async (fn, cfg) => {
      const active = await frameworksModule.getActiveFramework(db);
      const definition = { ...structuredClone(active.definition), version: "1.1" };
      await db.insert(schema.frameworks).values({ code: "NSF", version: "1.1", name: active.name, status: "draft", definition, checksum: "other-click" });
      return real(fn, cfg);
    });
    try {
      const err = await createDraft(db, actor).catch((e) => e);
      expect(err).toBeInstanceOf(DraftExistsError);
      expect(err.message).toBe("A draft already exists. Open it or discard it first.");
    } finally {
      spy.mockRestore();
    }
    expect((await db.select().from(schema.frameworks).where(eq(schema.frameworks.status, "draft"))).map((r) => r.checksum)).toEqual(["other-click"]);
  });

  test("saving forces sample on and returns validation issues without refusing", async () => {
    const { definition } = await createDraft(db, actor);
    const edited = structuredClone(definition);
    edited.sample = false;
    edited.version = " 1.2 ";
    edited.name = "";
    const { issues } = await saveDraft(db, actor, edited);
    expect(issues.some((i) => i.path === "name")).toBe(true);
    const draft = (await getDraft(db))!;
    expect(draft.definition.sample).toBe(true);
    expect(draft.definition.version).toBe("1.2");
    const [row] = await db.select().from(schema.frameworks).where(eq(schema.frameworks.status, "draft"));
    expect(row.version).toBe("1.2");
    expect(row.name).toBe("");
    expect(draft.issues).toEqual(issues);
  });

  test("discarding removes the draft and logs it", async () => {
    await createDraft(db, actor);
    await discardDraft(db, actor);
    expect(await getDraft(db)).toBeNull();
    const logs = await db.select().from(schema.activityLog).where(eq(schema.activityLog.actorId, actor.id));
    expect(logs.map((l) => l.text)).toContain("Discarded draft v1.1");
  });

  test("published versions can't be edited: saving when no draft exists is a 404", async () => {
    const active = (await listFrameworks(db))[0];
    const def = (await db.select().from(schema.frameworks).where(eq(schema.frameworks.id, active.id)))[0].definition;
    await expect(saveDraft(db, actor, def)).rejects.toBeInstanceOf(NotFoundError);
    await expect(saveDraft(db, actor, def)).rejects.toThrow("There is no draft. Start one from the active version.");
    await expect(discardDraft(db, actor)).rejects.toBeInstanceOf(NotFoundError);
  });

  test("preview and publish refuse a draft with issues, listing the count", async () => {
    await draftWith((d) => {
      d.name = "";
    });
    await expect(previewDraft(db)).rejects.toThrow(/^Fix 1 problem before previewing or publishing\.$/);
    await expect(publishDraft(db, actor, "1.1")).rejects.toBeInstanceOf(ValidationError);
    await expect(publishDraft(db, actor, "1.1")).rejects.toThrow("Fix 1 problem");
  });

  test("preview lists grade changes first and writes nothing", async () => {
    await draftWith(raiseGold);
    const before = await evalCount();
    const { rows, counts } = await previewDraft(db);
    expect(counts.down).toBeGreaterThanOrEqual(1);
    expect(rows[0].change).toBe("down");
    const order = rows.map((r) => ["down", "up", "same"].indexOf(r.change));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(counts.up + counts.down + counts.same).toBe(rows.length);
    expect(await evalCount()).toBe(before);
  });

  test("publish needs the version typed exactly", async () => {
    await draftWith(raiseGold);
    await expect(publishDraft(db, actor, "1.0")).rejects.toThrow("Type the version label, 1.1, to publish.");
    expect((await getDraft(db))!.definition.version).toBe("1.1");
  });

  test("publish makes the draft active, retires the old version, re-scores every non-archived device and supersedes no certificate", async () => {
    const evidence = (await getDevice(db, STORY))!.evidence.find((e) => e.type === "npu_benchmark")!;
    await updateEvidence(db, evidence.id, { status: "verified", verifiedBy: "lab" });
    const cert = await issueCertificate(db, STORY, { today: "2026-12-04" });
    const [{ id: archivedId }] = await db.select({ id: schema.devices.id }).from(schema.devices).where(eq(schema.devices.slug, "apple-macbook-pro-14-m4-pro")).limit(1);
    await db.update(schema.devices).set({ archivedAt: new Date() }).where(eq(schema.devices.id, archivedId));
    const live = (await db.select({ n: count() }).from(schema.devices).where(isNull(schema.devices.archivedAt)))[0].n;

    const { id } = await draftWith(raiseGold);
    const result = await publishDraft(db, actor, " 1.1 ");
    expect(result.version).toBe("1.1");
    expect(result.reevaluated).toBe(live);

    const statuses = await db.select({ version: schema.frameworks.version, status: schema.frameworks.status, publishedAt: schema.frameworks.publishedAt }).from(schema.frameworks);
    expect(statuses.find((s) => s.version === "1.0")!.status).toBe("retired");
    const now = statuses.find((s) => s.version === "1.1")!;
    expect(now.status).toBe("active");
    expect(now.publishedAt).not.toBeNull();
    const underDraft = (await db.select({ n: count() }).from(schema.evaluations).where(and(eq(schema.evaluations.frameworkId, id), eq(schema.evaluations.status, "completed"))))[0].n;
    expect(underDraft).toBe(live);

    const certs = await db.select({ status: schema.certificates.status }).from(schema.certificates);
    expect(certs.every((c) => c.status === "active")).toBe(true);
    expect(cert.code).toBeTruthy();

    const logs = await db.select().from(schema.activityLog).where(eq(schema.activityLog.actorId, actor.id));
    const published = logs.find((l) => l.text.includes("Published"))!;
    expect(published.text).toMatch(/^Published .+ v1\.1: (\d+ devices? changes? grade: .+|No device changes grade)$/);
  });

  test("publish is all-or-nothing", async () => {
    const { id } = await draftWith(raiseGold);
    const real = evaluationsModule.runEvaluation;
    let calls = 0;
    const spy = vi.spyOn(evaluationsModule, "runEvaluation").mockImplementation(async (...args) => {
      calls += 1;
      if (calls === 3) throw new Error("boom");
      return real(...args);
    });
    try {
      await expect(publishDraft(db, actor, "1.1")).rejects.toThrow("boom");
    } finally {
      spy.mockRestore();
    }
    const rows = await db.select({ version: schema.frameworks.version, status: schema.frameworks.status }).from(schema.frameworks);
    expect(rows.find((r) => r.version === "1.1")!.status).toBe("draft");
    expect(rows.find((r) => r.version === "1.0")!.status).toBe("active");
    expect((await db.select({ n: count() }).from(schema.evaluations).where(eq(schema.evaluations.frameworkId, id)))[0].n).toBe(0);
    const logs = await db.select().from(schema.activityLog).where(eq(schema.activityLog.actorId, actor.id));
    expect(logs.some((l) => l.text.includes("Published"))).toBe(false);
  });
});

/** Simulates a publish landing between a save/discard finding the draft and acting on it. */
async function publishBehindTheirBack() {
  await db.update(schema.frameworks).set({ status: "retired" }).where(eq(schema.frameworks.status, "active"));
  await db.update(schema.frameworks).set({ status: "active", publishedAt: new Date() }).where(eq(schema.frameworks.status, "draft"));
}

describe("a draft that was published meanwhile", () => {
  test("saving never rewrites the row that just became active", async () => {
    const { id, definition } = await createDraft(db, actor);
    const [before] = await db.select().from(schema.frameworks).where(eq(schema.frameworks.id, id));
    const real = frameworksModule.getActiveFramework;
    const spy = vi.spyOn(frameworksModule, "getActiveFramework").mockImplementationOnce(async (d) => {
      await publishBehindTheirBack();
      return real(d);
    });
    try {
      await expect(saveDraft(db, actor, { ...structuredClone(definition), name: "Rewritten", version: "9.9" })).rejects.toBeInstanceOf(NotFoundError);
    } finally {
      spy.mockRestore();
    }
    const [after] = await db.select().from(schema.frameworks).where(eq(schema.frameworks.id, id));
    expect(after.status).toBe("active");
    expect(after.checksum).toBe(before.checksum);
    expect(after.version).toBe("1.1");
    expect(after.definition).toEqual(before.definition);
  });

  test("discarding never deletes the row that just became active", async () => {
    const { id } = await createDraft(db, actor);
    const real = db.transaction.bind(db);
    const spy = vi.spyOn(db, "transaction").mockImplementationOnce(async (fn, cfg) => {
      await publishBehindTheirBack();
      return real(fn, cfg);
    });
    try {
      await expect(discardDraft(db, actor)).rejects.toBeInstanceOf(NotFoundError);
    } finally {
      spy.mockRestore();
    }
    const [row] = await db.select().from(schema.frameworks).where(eq(schema.frameworks.id, id));
    expect(row.status).toBe("active");
    const logs = await db.select().from(schema.activityLog).where(eq(schema.activityLog.actorId, actor.id));
    expect(logs.some((l) => l.text.includes("Discarded"))).toBe(false);
  });
});

describe("gradeChangeSummary", () => {
  test("words the counts", () => {
    expect(gradeChangeSummary({ up: 1, down: 2, same: 5 })).toBe("3 devices change grade: 2 down, 1 up");
    expect(gradeChangeSummary({ up: 1, down: 0, same: 5 })).toBe("1 device changes grade: 1 up");
    expect(gradeChangeSummary({ up: 0, down: 0, same: 5 })).toBe("No device changes grade");
  });
});

describe("previewCountsText", () => {
  test("states the grade changes up and down, and how many devices keep their grade", () => {
    expect(previewCountsText({ up: 1, down: 2, same: 14 })).toBe("3 devices change grade: 2 down, 1 up. 14 devices keep their grade.");
    expect(previewCountsText({ up: 1, down: 0, same: 1 })).toBe("1 device changes grade: 1 up. 1 device keeps its grade.");
    expect(previewCountsText({ up: 0, down: 0, same: 17 })).toBe("No device changes grade. All 17 keep their grade.");
  });
});

describe("the public overview's activity feed", () => {
  test("names no staff member and leaves out draft work, but keeps the publish", async () => {
    await createStaff(db, null, { username: "jane", displayName: "Jane Doe", temporaryPassword: "correct horse battery" });
    await db.update(schema.staffUsers).set({ mustChangePassword: false }).where(eq(schema.staffUsers.username, "jane"));
    const jane = (await signIn(db, "jane", "correct horse battery"))!.staff;
    await createDraft(db, jane);
    await discardDraft(db, jane);
    const { definition } = await createDraft(db, jane);
    const next = structuredClone(definition);
    raiseGold(next);
    await saveDraft(db, jane, next);
    await publishDraft(db, jane, "1.1");

    const feed = (await listPublicActivity(db, 100)).map((a) => a.text);
    expect(feed.some((t) => t.includes("Jane Doe"))).toBe(false);
    expect(feed.some((t) => /draft/i.test(t))).toBe(false);
    expect(feed.some((t) => t.startsWith("Published ") && t.includes("v1.1"))).toBe(true);
  });
});
