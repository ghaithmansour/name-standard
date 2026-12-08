import { eq } from "drizzle-orm";
import { and, desc } from "drizzle-orm";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createTestDb, type Db } from "@/server/db/client";
import * as schema from "@/server/db/schema";
import { ConfirmReplaceError, ValidationError } from "@/server/errors";
import { getCertificateHistory, issueCertificate, verifyCertificateByCode } from "@/server/services/certificates";
import { getDevice } from "@/server/services/devices";
import { runEvaluation } from "@/server/services/evaluations";
import { updateEvidence } from "@/server/services/evidence";
import { getActiveFramework } from "@/server/services/frameworks";
import { activateVariant } from "../fixtures/frameworks";
import { addStaff } from "../fixtures/staff";

const STORY = "hp-elitebook-x-g1a-14";

async function evidenceOf(db: Db, type: "spec_sheet" | "npu_benchmark") {
  return (await getDevice(db, STORY))!.evidence.find((e) => e.type === type)!;
}

/** The story device verified by lab on its benchmark: Gold under NSF 1.0, with a certificate. */
async function goldWithCertificate(db: Db) {
  await updateEvidence(db, (await evidenceOf(db, "npu_benchmark")).id, { status: "verified", verifiedBy: "lab" });
  expect((await getDevice(db, STORY))!.awardedGrade).toBe("gold");
  return issueCertificate(db, STORY, { today: "2026-12-04" });
}

const raiseGold = (d: { grades: { key: string; minScore: number }[] }) => {
  d.grades.find((g) => g.key === "gold")!.minScore = 95;
};

describe("certificates across framework versions", () => {
  let db: Db;
  beforeEach(async () => {
    db = await createTestDb();
  });

  test("a re-evaluation under a new version keeps an older-version certificate valid", async () => {
    const cert = await goldWithCertificate(db);
    await activateVariant(db, "1.1", raiseGold);
    const { evaluation } = await runEvaluation(db, STORY);
    expect(evaluation.awardedGrade).toBe("silver");
    expect((await verifyCertificateByCode(db, cert.code, "2027-01-01")).state).toBe("valid");
  });

  test("a data change that lowers the grade under the certificate's own version supersedes it", async () => {
    const cert = await goldWithCertificate(db);
    await activateVariant(db, "1.1", raiseGold);
    await runEvaluation(db, STORY);
    await updateEvidence(db, (await evidenceOf(db, "npu_benchmark")).id, { status: "rejected" });
    expect((await verifyCertificateByCode(db, cert.code, "2027-01-01")).state).toBe("superseded");
    const history = await getCertificateHistory(db, cert.code);
    expect(history.find((e) => e.kind === "superseded")!.detail).toContain("NSF 1.0");
  });

  test("a data change that keeps the grade under the certificate's own version keeps it", async () => {
    const cert = await goldWithCertificate(db);
    await activateVariant(db, "1.1", raiseGold);
    await runEvaluation(db, STORY);
    await updateEvidence(db, (await evidenceOf(db, "spec_sheet")).id, { status: "verified", verifiedBy: "lab" });
    expect((await verifyCertificateByCode(db, cert.code, "2027-01-01")).state).toBe("valid");
  });

  test("an evaluation that waited for a publish is scored under the version it published", async () => {
    // A publish holds the device's row lock until it commits; this evaluation queues behind it.
    const real = db.transaction.bind(db);
    const spy = vi.spyOn(db, "transaction").mockImplementationOnce(async (fn, cfg) => {
      await activateVariant(db, "1.1", raiseGold);
      return real(fn, cfg);
    });
    try {
      await runEvaluation(db, STORY);
    } finally {
      spy.mockRestore();
    }
    const active = await getActiveFramework(db);
    const [latest] = await db
      .select({ frameworkId: schema.evaluations.frameworkId })
      .from(schema.evaluations)
      .innerJoin(schema.devices, eq(schema.devices.id, schema.evaluations.deviceId))
      .where(and(eq(schema.devices.slug, STORY), eq(schema.evaluations.status, "completed")))
      .orderBy(desc(schema.evaluations.createdAt));
    expect(active.version).toBe("1.1");
    expect(latest.frameworkId).toBe(active.id);
  });

  test("a re-evaluation reports exactly the certificates it superseded, whatever the active-version grade did", async () => {
    const cert = await goldWithCertificate(db);
    await activateVariant(db, "1.1", raiseGold);
    // The grade under 1.1 changes (Gold → Silver) but the 1.0 certificate still holds.
    const regraded = await runEvaluation(db, STORY);
    expect(regraded.gradeChanged).toBe(true);
    expect(regraded.supersededCertificates).toEqual([]);
    // Rejecting the benchmark leaves the 1.1 grade at Silver but drops it under 1.0.
    const { reevaluation } = await updateEvidence(db, (await evidenceOf(db, "npu_benchmark")).id, { status: "rejected" });
    expect(reevaluation.gradeChanged).toBe(false);
    expect(reevaluation.supersededCertificates).toEqual([cert.code]);
  });

  test("an expired older-version certificate is replaced without asking", async () => {
    const old = await goldWithCertificate(db);
    await activateVariant(db, "1.1", raiseGold);
    await runEvaluation(db, STORY);
    const fresh = await issueCertificate(db, STORY, { today: "2028-12-05" });
    expect(fresh.framework).toBe("NSF 1.1");
    expect((await getCertificateHistory(db, old.code)).find((e) => e.kind === "superseded")!.detail).toBe(`Replaced by ${fresh.code}`);
  });

  test("an older-version certificate on its last valid day still asks", async () => {
    await goldWithCertificate(db);
    await activateVariant(db, "1.1", raiseGold);
    await runEvaluation(db, STORY);
    await expect(issueCertificate(db, STORY, { today: "2028-12-04" })).rejects.toBeInstanceOf(ConfirmReplaceError);
  });

  test("issuing over an older-version certificate needs confirmation naming it", async () => {
    const old = await goldWithCertificate(db);
    await activateVariant(db, "1.1", raiseGold);
    await runEvaluation(db, STORY);
    const err = await issueCertificate(db, STORY, { today: "2026-12-05" }).catch((e) => e);
    expect(err).toBeInstanceOf(ConfirmReplaceError);
    expect(err.message).toContain("Gold (NSF 1.0");
    expect(err.message).toContain("NSF 1.1");
    expect(err.details).toMatchObject({ code: old.code, grade: "gold", framework: "NSF 1.0", expiresAt: "2028-12-04" });

    const fresh = await issueCertificate(db, STORY, { today: "2026-12-05", replace: old.code });
    expect(fresh.status).toBe("active");
    expect(fresh.framework).toBe("NSF 1.1");
    expect((await verifyCertificateByCode(db, old.code, "2027-01-01")).state).toBe("superseded");
    expect((await getCertificateHistory(db, old.code)).find((e) => e.kind === "superseded")!.detail).toBe(`Replaced by ${fresh.code}`);
  });

  test("issuing needs an evaluation under the active version", async () => {
    await goldWithCertificate(db);
    await activateVariant(db, "1.1", raiseGold);
    await expect(issueCertificate(db, STORY, { today: "2026-12-05" })).rejects.toThrow(ValidationError);
    await expect(issueCertificate(db, STORY, { today: "2026-12-05" })).rejects.toThrow("Re-run the evaluation under NSF 1.1 before issuing.");
  });

  test("actors are recorded on activity and certificate events", async () => {
    const { staff } = await addStaff(db, { username: "ada" });
    await updateEvidence(db, (await evidenceOf(db, "npu_benchmark")).id, { status: "verified", verifiedBy: "lab" }, staff.id);
    const cert = await issueCertificate(db, STORY, { today: "2026-12-04", actorId: staff.id });
    const actors = (await db.select({ k: schema.activityLog.kind, a: schema.activityLog.actorId }).from(schema.activityLog).where(eq(schema.activityLog.actorId, staff.id))).map((r) => r.k);
    expect(actors).toEqual(expect.arrayContaining(["evidence", "evaluation", "certificate"]));
    const [issued] = await db.select().from(schema.certificateEvents).where(eq(schema.certificateEvents.certificateId, (await db.select().from(schema.certificates).where(eq(schema.certificates.code, cert.code)))[0].id));
    expect(issued.actorId).toBe(staff.id);
  });
});
