import "server-only";
import { desc, eq, isNotNull, isNull } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { activityLog, certificates, devices, frameworks, staffUsers } from "@/server/db/schema";
import { listEvidenceQueue } from "@/components/certify/queries";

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
