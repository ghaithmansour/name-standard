import { and, desc, eq, isNull, notInArray } from "drizzle-orm";
import { roundHalfUp } from "@/engine/round";
import { GRADE_ORDER, type GradeKey } from "@/engine/types";
import type { Db } from "../db/client";
import { activityLog, certificates, devices, evaluations } from "../db/schema";
import { DRAFT_ACTIVITY } from "./criteria";
import { getActiveFramework } from "./frameworks";

export interface Dashboard {
  deviceCount: number;
  evaluatedCount: number;
  activeCertificates: number;
  gradeDistribution: Record<GradeKey, number>;
  heldBackCount: number;
  averageScore: number;
  recentActivity: { at: string; kind: string; text: string }[];
  framework: { code: string; version: string; name: string; checksum: string; sample: boolean };
}

/** Activity kinds kept off the public overview: staff account events and unpublished criteria drafts. */
const STAFF_ONLY_ACTIVITY = ["staff", DRAFT_ACTIVITY];

/** The public activity feed, newest first. Entries never name staff members; see the admin activity page for who did what. */
export async function listPublicActivity(db: Db, limit: number): Promise<Dashboard["recentActivity"]> {
  const rows = await db.select().from(activityLog).where(notInArray(activityLog.kind, STAFF_ONLY_ACTIVITY)).orderBy(desc(activityLog.at)).limit(limit);
  return rows.map((a) => ({ at: a.at.toISOString(), kind: a.kind, text: a.text }));
}

export async function getDashboard(db: Db): Promise<Dashboard> {
  const [deviceCount, completed, activeCertificates, activity, framework] = await Promise.all([
    db.$count(devices, isNull(devices.archivedAt)),
    db.select({ total: evaluations.totalScore, band: evaluations.scoreBand, grade: evaluations.awardedGrade }).from(evaluations).innerJoin(devices, eq(devices.id, evaluations.deviceId)).where(and(eq(evaluations.status, "completed"), isNull(devices.archivedAt))),
    db.$count(certificates, eq(certificates.status, "active")),
    listPublicActivity(db, 12),
    getActiveFramework(db),
  ]);

  const gradeDistribution = Object.fromEntries(GRADE_ORDER.map((g) => [g, 0])) as Record<GradeKey, number>;
  for (const e of completed) gradeDistribution[e.grade] += 1;

  return {
    deviceCount,
    evaluatedCount: completed.length,
    activeCertificates,
    gradeDistribution,
    heldBackCount: completed.filter((e) => e.band !== e.grade).length,
    averageScore: completed.length ? roundHalfUp(completed.reduce((a, e) => a + e.total, 0) / completed.length, 1) : 0,
    recentActivity: activity,
    framework: {
      code: framework.code,
      version: framework.version,
      name: framework.name,
      checksum: framework.checksum,
      sample: framework.definition.sample,
    },
  };
}
