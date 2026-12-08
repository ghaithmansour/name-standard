import { and, desc, eq, isNull, ne } from "drizzle-orm";
import { roundHalfUp } from "@/engine/round";
import { GRADE_ORDER, type GradeKey } from "@/engine/types";
import type { Db } from "../db/client";
import { activityLog, certificates, devices, evaluations } from "../db/schema";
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

export async function getDashboard(db: Db): Promise<Dashboard> {
  const [deviceCount, completed, activeCertificates, activity, framework] = await Promise.all([
    db.$count(devices, isNull(devices.archivedAt)),
    db.select({ total: evaluations.totalScore, band: evaluations.scoreBand, grade: evaluations.awardedGrade }).from(evaluations).innerJoin(devices, eq(devices.id, evaluations.deviceId)).where(and(eq(evaluations.status, "completed"), isNull(devices.archivedAt))),
    db.$count(certificates, eq(certificates.status, "active")),
    db.select().from(activityLog).where(ne(activityLog.kind, "staff")).orderBy(desc(activityLog.at)).limit(12),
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
    recentActivity: activity.map((a) => ({ at: a.at.toISOString(), kind: a.kind, text: a.text })),
    framework: {
      code: framework.code,
      version: framework.version,
      name: framework.name,
      checksum: framework.checksum,
      sample: framework.definition.sample,
    },
  };
}
