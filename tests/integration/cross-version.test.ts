import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, test } from "vitest";
import { createTestDb, type Db } from "@/server/db/client";
import * as schema from "@/server/db/schema";
import { ConfirmReplaceError, ValidationError } from "@/server/errors";
import { getCertificateHistory, issueCertificate, verifyCertificateByCode } from "@/server/services/certificates";
import { getDevice } from "@/server/services/devices";
import { runEvaluation } from "@/server/services/evaluations";
import { updateEvidence } from "@/server/services/evidence";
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
