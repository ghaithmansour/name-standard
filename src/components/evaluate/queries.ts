import "server-only";
import { desc, eq } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { devices, evaluations } from "@/server/db/schema";

/** The latest evaluation runs across the catalogue, including ones since replaced by a re-run. */
export async function recentEvaluations(db: Db, limit = 8) {
  const rows = await db
    .select({
      id: evaluations.id,
      slug: devices.slug,
      name: devices.name,
      total: evaluations.totalScore,
      scoreBand: evaluations.scoreBand,
      awardedGrade: evaluations.awardedGrade,
      status: evaluations.status,
      createdAt: evaluations.createdAt,
    })
    .from(evaluations)
    .innerJoin(devices, eq(devices.id, evaluations.deviceId))
    .orderBy(desc(evaluations.createdAt), desc(evaluations.id))
    .limit(limit);
  return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
}
