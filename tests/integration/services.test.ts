import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, test } from "vitest";
import { createTestDb, type Db } from "@/server/db/client";
import * as schema from "@/server/db/schema";
import { NotCertifiableError, ValidationError } from "@/server/errors";
import { issueCertificate, revokeCertificate, verifyCertificateByCode } from "@/server/services/certificates";
import { getDashboard } from "@/server/services/dashboard";
import { filterDevices, getDevice, listDevices } from "@/server/services/devices";
import { updateEvidence } from "@/server/services/evidence";

const STORY = "hp-elitebook-x-g1a-14";
const CODE = /^NS-\d{4}-\d{4}-[0-9A-F]{4}$/;

describe("devices", () => {
  let db: Db;
  beforeAll(async () => {
    db = await createTestDb();
  });

  test("lists every device with its grade", async () => {
    const all = await listDevices(db);
    expect(all.length).toBeGreaterThanOrEqual(10);
    expect(all.every((d) => d.awardedGrade !== null && d.score !== null)).toBe(true);
  });

  test("filters by category, grade and text", async () => {
    expect((await listDevices(db, { category: "ai_desktop" })).every((d) => d.category === "ai_desktop")).toBe(true);
    expect((await listDevices(db, { grade: "platinum" })).map((d) => d.slug)).toEqual(["hp-zbook-ultra-g1a-14"]);
    expect((await listDevices(db, { q: "thinkpad" })).every((d) => d.name.toLowerCase().includes("thinkpad"))).toBe(true);
  });

  test("a summary names the grade a device is held back from and the gates holding it", async () => {
    const all = await listDevices(db);
    const story = all.find((d) => d.slug === STORY)!;
    expect(story.heldBack).toEqual({ grade: "gold", gates: ["Evidence verified by manufacturer or lab"] });
    const atBand = all.filter((d) => d.scoreBand === d.awardedGrade);
    expect(atBand.length).toBeGreaterThan(0);
    expect(atBand.every((d) => d.heldBack === null)).toBe(true);
    // The summary agrees with the full evaluation, so pages need no per-device lookup.
    const detail = (await getDevice(db, STORY))!;
    expect(story.heldBack!.gates).toEqual(detail.evaluation!.heldBackBy[0].gates.map((g) => g.label));
  });

  test("filterDevices applies the list filters to an already loaded list", async () => {
    const all = await listDevices(db);
    for (const f of [{ category: "ai_desktop" as const }, { grade: "gold" as const }, { q: "THINKPAD" }, { category: "ai_laptop" as const, grade: "silver" as const, q: "hp" }, {}]) {
      expect(filterDevices(all, f)).toEqual(await listDevices(db, f));
    }
  });

  test("device detail carries spec, evidence and evaluation; unknown slug is null", async () => {
    const d = (await getDevice(db, STORY))!;
    expect(d.spec.npuTops).toBe(55);
    expect(d.evidence).toHaveLength(3);
    expect(d.evaluation!.total).toBe(84.2);
    expect(d.scoreBand).toBe("gold");
    expect(d.awardedGrade).toBe("silver");
    expect(await getDevice(db, "no-such-device")).toBeNull();
  });
});

describe("evidence and re-grading", () => {
  let db: Db;
  beforeAll(async () => {
    db = await createTestDb();
  });

  test("verifying the pending benchmark lifts the story device from Silver to Gold", async () => {
    const d = (await getDevice(db, STORY))!;
    const bench = d.evidence.find((e) => e.type === "npu_benchmark")!;
    expect(bench.status).toBe("pending");
    const r = await updateEvidence(db, bench.id, { status: "verified", verifiedBy: "manufacturer" });
    expect(r.evidence.status).toBe("verified");
    expect(r.reevaluation).toMatchObject({ previousGrade: "silver", gradeChanged: true });
    expect(r.reevaluation.evaluation.awardedGrade).toBe("gold");
  });

  test("verified status requires a verifier", async () => {
    const d = (await getDevice(db, STORY))!;
    await expect(updateEvidence(db, d.evidence[0].id, { status: "verified" })).rejects.toThrow(ValidationError);
  });
});

describe("certificates", () => {
  let db: Db;
  beforeAll(async () => {
    db = await createTestDb();
  });

  test("issues a certificate that verifies as valid, whatever the code's case or spacing", async () => {
    const c = await issueCertificate(db, STORY, { today: "2026-12-04" });
    expect(c.code).toMatch(CODE);
    expect(c).toMatchObject({ grade: "silver", score: 84.2, issuedAt: "2026-12-04", expiresAt: "2028-12-04", status: "active" });
    expect((await verifyCertificateByCode(db, c.code, "2027-01-01")).state).toBe("valid");
    expect((await verifyCertificateByCode(db, `  ${c.code.toLowerCase()} `, "2027-01-01")).state).toBe("valid");
    expect((await verifyCertificateByCode(db, c.code, "2099-01-01")).state).toBe("expired");
  });

  test("an unknown code is not_found", async () => {
    expect(await verifyCertificateByCode(db, "NS-0000-0000-ZZZZ")).toEqual({ state: "not_found", certificate: null, device: null });
  });

  test("rejecting evidence after issue supersedes the certificate", async () => {
    const c = await issueCertificate(db, "lenovo-thinkpad-p14s-gen6-amd", { today: "2026-12-04" });
    const d = (await getDevice(db, "lenovo-thinkpad-p14s-gen6-amd"))!;
    const sheet = d.evidence.find((e) => e.type === "spec_sheet")!;
    const r = await updateEvidence(db, sheet.id, { status: "rejected" });
    expect(r.reevaluation.gradeChanged).toBe(true);
    expect((await verifyCertificateByCode(db, c.code, "2027-01-01")).state).toBe("superseded");
  });

  test("a stored payload edited outside the platform is reported as tampered", async () => {
    const c = await issueCertificate(db, "hp-zbook-ultra-g1a-14", { today: "2026-12-04" });
    await db.update(schema.certificates).set({ payload: { ...c.payload, score: 99 } }).where(eq(schema.certificates.code, c.code));
    expect((await verifyCertificateByCode(db, c.code, "2027-01-01")).state).toBe("tampered");
  });

  test("a certificate column edited outside the platform is reported as tampered, and the view shows the sealed values", async () => {
    const c = await issueCertificate(db, "asus-expertbook-p5-p5405csa", { today: "2026-12-04" });
    await db.update(schema.certificates).set({ grade: "platinum", score: 99.9 }).where(eq(schema.certificates.code, c.code));
    const v = await verifyCertificateByCode(db, c.code, "2027-01-01");
    expect(v.state).toBe("tampered");
    expect(v.certificate).toMatchObject({ grade: c.payload.grade, score: c.payload.score });
  });

  test("re-issuing supersedes the previous certificate; revoking is reported", async () => {
    const first = await issueCertificate(db, "dell-latitude-7455", { today: "2026-12-04" });
    const second = await issueCertificate(db, "dell-latitude-7455", { today: "2026-12-05" });
    expect(second.code).not.toBe(first.code);
    expect((await verifyCertificateByCode(db, first.code, "2027-01-01")).state).toBe("superseded");
    await revokeCertificate(db, second.code, "Demo revocation");
    expect((await verifyCertificateByCode(db, second.code, "2027-01-01")).state).toBe("revoked");
  });

  test("a Basic device cannot be certified", async () => {
    await expect(issueCertificate(db, "apple-mac-mini-m4")).rejects.toThrow(NotCertifiableError);
  });
});

describe("integrity constraints", () => {
  test("a device can hold only one completed evaluation and one active certificate", async () => {
    const db = await createTestDb();
    const [ev] = await db.select().from(schema.evaluations).where(eq(schema.evaluations.status, "completed")).limit(1);
    const { id: _id, createdAt: _c, ...copy } = ev;
    await expect(db.insert(schema.evaluations).values(copy)).rejects.toThrow();
    const cert = await issueCertificate(db, "lenovo-thinkpad-p14s-gen6-amd", { today: "2026-12-04" });
    const [row] = await db.select().from(schema.certificates).where(eq(schema.certificates.code, cert.code));
    const { id: _cid, createdAt: _cc, ...certCopy } = row;
    await expect(db.insert(schema.certificates).values({ ...certCopy, code: "NS-2026-1204-DUPE" })).rejects.toThrow();
  });

  test("only one framework can be active", async () => {
    const db = await createTestDb();
    const [fw] = await db.select().from(schema.frameworks).limit(1);
    await expect(db.insert(schema.frameworks).values({ code: "NSF", version: "9.9", name: fw.name, status: "active", definition: fw.definition, checksum: fw.checksum })).rejects.toThrow();
  });
});

describe("dashboard", () => {
  test("grade distribution covers every device", async () => {
    const db = await createTestDb();
    const d = await getDashboard(db);
    expect(Object.values(d.gradeDistribution).reduce((a, b) => a + b, 0)).toBe(d.deviceCount);
    expect(d.evaluatedCount).toBe(d.deviceCount);
    expect(d.heldBackCount).toBeGreaterThanOrEqual(1);
    expect(d.framework).toMatchObject({ code: "NSF", version: "1.0", sample: true });
    expect(d.recentActivity.length).toBeGreaterThan(0);
  });
});
