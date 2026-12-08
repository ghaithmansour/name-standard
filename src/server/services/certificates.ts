import { and, desc, eq } from "drizzle-orm";
import {
  addMonths,
  certificateCode,
  fingerprint,
  normalizeCode,
  verifyCertificate,
  type CertificatePayload,
  type CertificateState,
} from "@/engine/certificate";
import { GRADE_LABEL } from "@/engine/labels";
import { fmtDate } from "@/lib/format";
import type { Db } from "../db/client";
import { activityLog, certificateEvents, certificates, devices, evaluations } from "../db/schema";
import { ConfirmReplaceError, NotCertifiableError, NotFoundError, ValidationError } from "../errors";
import { toCertificateView, type CertificateView } from "./devices";
import { getActiveFramework } from "./frameworks";

export const todayIso = () => new Date().toISOString().slice(0, 10);

/**
 * Issue a certificate for the device's current evaluation, which must be under the active framework.
 * A same-version active certificate is superseded; a still-valid one from an older version is
 * replaced only when `opts.replace` names it.
 */
export async function issueCertificate(
  db: Db,
  slug: string,
  opts: { today?: string; actorId?: string; replace?: string } = {},
): Promise<CertificateView> {
  const today = opts.today ?? todayIso();
  const actorId = opts.actorId;
  const [found] = await db.select({ id: devices.id }).from(devices).where(eq(devices.slug, slug)).limit(1);
  if (!found) throw new NotFoundError(`Device ${slug} was not found.`);
  const framework = await getActiveFramework(db);

  return db.transaction(async (tx) => {
    // Serialise issuing (and evaluating) for one device, then read its current evaluation.
    await tx.select({ id: devices.id }).from(devices).where(eq(devices.id, found.id)).for("update");
    const [row] = await tx
      .select({ device: devices, evaluation: evaluations })
      .from(devices)
      .innerJoin(evaluations, and(eq(evaluations.deviceId, devices.id), eq(evaluations.status, "completed")))
      .where(eq(devices.id, found.id))
      .limit(1);
    if (!row) throw new NotFoundError(`Device ${slug} has not been evaluated.`);
    if (row.evaluation.frameworkId !== framework.id) {
      throw new ValidationError(`Re-run the evaluation under ${framework.code} ${framework.version} before issuing.`);
    }
    const result = row.evaluation.result;
    if (!result.certifiable) {
      throw new NotCertifiableError(`${row.device.name} is graded ${GRADE_LABEL[result.awardedGrade]}. A certificate needs at least Standard.`);
    }

    const issued = new Date(`${today}T00:00:00Z`);
    let code = "";
    for (let attempt = 0; ; attempt++) {
      code = certificateCode(issued, `${row.evaluation.id}:${attempt}`);
      const [clash] = await tx.select({ id: certificates.id }).from(certificates).where(eq(certificates.code, code)).limit(1);
      if (!clash) break;
    }

    const payload: CertificatePayload = {
      code,
      deviceSlug: row.device.slug,
      deviceName: row.device.name,
      frameworkCode: result.frameworkCode,
      frameworkVersion: result.frameworkVersion,
      frameworkChecksum: result.frameworkChecksum,
      inputHash: result.inputHash,
      score: result.total,
      grade: result.awardedGrade,
      issuedAt: today,
      expiresAt: addMonths(today, framework.definition.certificateValidityMonths),
      specimen: true,
    };

    const previous = await tx
      .select({ id: certificates.id, payload: certificates.payload })
      .from(certificates)
      .where(and(eq(certificates.deviceId, row.device.id), eq(certificates.status, "active")));
    for (const p of previous) {
      const older = p.payload.frameworkCode !== framework.code || p.payload.frameworkVersion !== framework.version;
      // Only a certificate that still stands needs confirming; an expired one is simply replaced.
      const stillValid = p.payload.expiresAt >= today;
      if (older && stillValid && opts.replace !== p.payload.code) {
        throw new ConfirmReplaceError(
          `This replaces ${GRADE_LABEL[p.payload.grade]} (${p.payload.frameworkCode} ${p.payload.frameworkVersion}, valid until ${fmtDate(p.payload.expiresAt)}) with ${GRADE_LABEL[payload.grade]} (${framework.code} ${framework.version}).`,
          { code: p.payload.code, grade: p.payload.grade, framework: `${p.payload.frameworkCode} ${p.payload.frameworkVersion}`, expiresAt: p.payload.expiresAt },
        );
      }
    }
    for (const p of previous) {
      await tx.update(certificates).set({ status: "superseded" }).where(eq(certificates.id, p.id));
      await tx.insert(certificateEvents).values({ certificateId: p.id, kind: "superseded", detail: `Replaced by ${code}`, actorId });
    }
    const [cert] = await tx
      .insert(certificates)
      .values({
        code,
        evaluationId: row.evaluation.id,
        deviceId: row.device.id,
        grade: payload.grade,
        score: payload.score,
        frameworkVersion: `${payload.frameworkCode} ${payload.frameworkVersion}`,
        issuedAt: payload.issuedAt,
        expiresAt: payload.expiresAt,
        status: "active",
        fingerprint: fingerprint(payload),
        payload,
      })
      .returning();
    await tx.insert(certificateEvents).values({ certificateId: cert.id, kind: "issued", detail: `${GRADE_LABEL[payload.grade]}, score ${payload.score.toFixed(1)}`, actorId });
    await tx.insert(activityLog).values({
      kind: "certificate",
      deviceId: row.device.id,
      text: `${GRADE_LABEL[payload.grade]} certificate ${code} issued to ${row.device.name}`,
      actorId,
    });
    return toCertificateView(cert);
  });
}

export async function verifyCertificateByCode(
  db: Db,
  rawCode: string,
  today: string = todayIso(),
): Promise<{ state: CertificateState; certificate: CertificateView | null; device: { slug: string; name: string } | null }> {
  const code = normalizeCode(rawCode);
  const [row] = await db
    .select({ cert: certificates, slug: devices.slug, name: devices.name })
    .from(certificates)
    .innerJoin(devices, eq(devices.id, certificates.deviceId))
    .where(eq(certificates.code, code))
    .limit(1);
  if (!row) return { state: "not_found", certificate: null, device: null };

  const c = row.cert;
  const { state } = verifyCertificate(
    { payload: c.payload, fingerprint: c.fingerprint, status: c.status, columns: { code: c.code, grade: c.grade, score: c.score, issuedAt: c.issuedAt, expiresAt: c.expiresAt } },
    today,
  );
  await db.insert(certificateEvents).values({ certificateId: row.cert.id, kind: "verified_lookup", detail: state });
  return { state, certificate: toCertificateView(row.cert), device: { slug: row.slug, name: row.name } };
}

export async function revokeCertificate(db: Db, rawCode: string, reason: string, actorId?: string): Promise<CertificateView> {
  const code = normalizeCode(rawCode);
  const [row] = await db
    .select({ cert: certificates, name: devices.name })
    .from(certificates)
    .innerJoin(devices, eq(devices.id, certificates.deviceId))
    .where(eq(certificates.code, code))
    .limit(1);
  if (!row) throw new NotFoundError(`Certificate ${code} was not found.`);
  const [updated] = await db.update(certificates).set({ status: "revoked" }).where(eq(certificates.id, row.cert.id)).returning();
  await db.insert(certificateEvents).values({ certificateId: row.cert.id, kind: "revoked", detail: reason, actorId });
  await db.insert(activityLog).values({ kind: "certificate", deviceId: row.cert.deviceId, text: `Certificate ${code} for ${row.name} revoked: ${reason}`, actorId });
  return toCertificateView(updated);
}

export async function getCertificateHistory(db: Db, rawCode: string) {
  const code = normalizeCode(rawCode);
  const [cert] = await db.select({ id: certificates.id }).from(certificates).where(eq(certificates.code, code)).limit(1);
  if (!cert) return [];
  const events = await db.select().from(certificateEvents).where(eq(certificateEvents.certificateId, cert.id)).orderBy(desc(certificateEvents.at));
  return events.map((e) => ({ kind: e.kind, at: e.at.toISOString(), detail: e.detail }));
}
