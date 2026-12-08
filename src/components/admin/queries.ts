import "server-only";
import { asc, desc, eq, isNotNull, isNull } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { activityLog, certificates, devices, frameworks, staffUsers, vendors } from "@/server/db/schema";
import { listEvidenceQueue } from "@/components/certify/queries";
import type { CertificateFacts } from "@/components/device/HallmarkConsole";
import { toCertificateView, type CertificateView } from "@/server/services/devices";

/** Reads for the staff admin overview and activity pages. */

export interface ActivityEntry {
  id: string;
  at: string;
  text: string;
  /** Display name of the staff member who did it; null for the system. */
  actor: string | null;
}

export async function listActivity(db: Db, limit: number): Promise<ActivityEntry[]> {
  const rows = await db
    .select({ id: activityLog.id, at: activityLog.at, text: activityLog.text, actor: staffUsers.displayName })
    .from(activityLog)
    .leftJoin(staffUsers, eq(staffUsers.id, activityLog.actorId))
    .orderBy(desc(activityLog.at))
    .limit(limit);
  return rows.map((r) => ({ id: r.id, at: r.at.toISOString(), text: r.text, actor: r.actor }));
}

export async function getOverviewCounts(db: Db) {
  const [inCatalogue, archived, queue, activeCertificates, drafts] = await Promise.all([
    db.$count(devices, isNull(devices.archivedAt)),
    db.$count(devices, isNotNull(devices.archivedAt)),
    listEvidenceQueue(db),
    db.$count(certificates, eq(certificates.status, "active")),
    db.$count(frameworks, eq(frameworks.status, "draft")),
  ]);
  return { inCatalogue, archived, awaitingDecision: queue.length, activeCertificates, hasDraft: drafts > 0 };
}

/** The most recent certificate of any status, to explain a superseded or revoked one when none is active. */
export async function latestCertificate(db: Db, deviceId: string): Promise<CertificateView | null> {
  const [row] = await db.select().from(certificates).where(eq(certificates.deviceId, deviceId)).orderBy(desc(certificates.createdAt)).limit(1);
  return row ? toCertificateView(row) : null;
}

export const certificateFacts = (c: CertificateView | null): CertificateFacts | null =>
  c && { code: c.code, grade: c.grade, score: c.score, issuedAt: c.issuedAt, expiresAt: c.expiresAt, status: c.status, fingerprint: c.fingerprint, framework: c.framework };

/** Makers for the device form's maker select, by name. */
export async function listVendors(db: Db): Promise<{ id: string; name: string }[]> {
  return db.select({ id: vendors.id, name: vendors.name }).from(vendors).orderBy(asc(vendors.name));
}
