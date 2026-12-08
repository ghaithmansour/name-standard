import { and, desc, eq } from "drizzle-orm";
import { evaluateDevice } from "@/engine/evaluate";
import { GRADE_LABEL } from "@/engine/labels";
import type { EvaluationResult, GradeKey } from "@/engine/types";
import type { Db } from "../db/client";
import { activityLog, certificateEvents, certificates, devices, deviceSpecs, dimensionScores, evaluations, evidence, frameworks } from "../db/schema";
import { NotFoundError } from "../errors";
import { getActiveFramework } from "./frameworks";
import { toEvidenceLevels, toSpecSnapshot } from "./mappers";

export type StoredEvaluation = EvaluationResult & { id: string; deviceSlug: string; createdAt: string };

/**
 * Evaluate a device against the active framework using its current specs and evidence.
 * Supersedes the previous evaluation. Each active certificate is then re-judged under its own
 * framework version (never the new one); it is superseded only if its grade under that version changed.
 * `supersededCertificates` lists the codes of the certificates this run superseded.
 */
export async function runEvaluation(
  db: Db,
  slug: string,
  opts: { actorId?: string } = {},
): Promise<{ evaluation: EvaluationResult & { id: string }; previousGrade: GradeKey | null; gradeChanged: boolean; supersededCertificates: string[] }> {
  const [found] = await db.select({ id: devices.id }).from(devices).where(eq(devices.slug, slug)).limit(1);
  if (!found) throw new NotFoundError(`Device ${slug} was not found.`);

  return db.transaction(async (tx) => {
    // Serialise evaluations of one device: concurrent requests wait here, then read fresh data.
    await tx.select({ id: devices.id }).from(devices).where(eq(devices.id, found.id)).for("update");
    // Read after the lock: a publish holds this device's lock until it commits, so an evaluation
    // that queued behind it sees the version it published.
    const framework = await getActiveFramework(tx as unknown as Db);
    const [device] = await tx
      .select({ id: devices.id, name: devices.name, category: devices.category, spec: deviceSpecs })
      .from(devices)
      .innerJoin(deviceSpecs, eq(deviceSpecs.deviceId, devices.id))
      .where(eq(devices.id, found.id));
    const evidenceRows = await tx.select().from(evidence).where(eq(evidence.deviceId, device.id));
    const input = { spec: toSpecSnapshot(device.spec, device.category), evidence: toEvidenceLevels(evidenceRows) };
    const result = evaluateDevice(input, framework.definition);

    const [previous] = await tx
      .select({ id: evaluations.id, awardedGrade: evaluations.awardedGrade })
      .from(evaluations)
      .where(and(eq(evaluations.deviceId, device.id), eq(evaluations.status, "completed")))
      .orderBy(desc(evaluations.createdAt))
      .limit(1);
    await tx.update(evaluations).set({ status: "superseded" }).where(and(eq(evaluations.deviceId, device.id), eq(evaluations.status, "completed")));

    const [row] = await tx
      .insert(evaluations)
      .values({
        deviceId: device.id,
        frameworkId: framework.id,
        status: "completed",
        totalScore: result.total,
        scoreBand: result.scoreBand,
        awardedGrade: result.awardedGrade,
        inputSnapshot: input,
        inputHash: result.inputHash,
        result,
      })
      .returning({ id: evaluations.id });

    await tx.insert(dimensionScores).values(
      result.dimensions.map((d) => ({ evaluationId: row.id, dimensionKey: d.key, weight: d.weight, score: d.score, contribution: d.contribution })),
    );

    const previousGrade = previous?.awardedGrade ?? null;
    const gradeChanged = previousGrade !== null && previousGrade !== result.awardedGrade;

    const active = await tx
      .select({ id: certificates.id, payload: certificates.payload, definition: frameworks.definition })
      .from(certificates)
      .innerJoin(evaluations, eq(evaluations.id, certificates.evaluationId))
      .innerJoin(frameworks, eq(frameworks.id, evaluations.frameworkId))
      .where(and(eq(certificates.deviceId, device.id), eq(certificates.status, "active")));
    const supersededCertificates: string[] = [];
    for (const c of active) {
      const own = evaluateDevice(input, c.definition).awardedGrade;
      if (own === c.payload.grade) continue;
      supersededCertificates.push(c.payload.code);
      await tx.update(certificates).set({ status: "superseded" }).where(eq(certificates.id, c.id));
      await tx.insert(certificateEvents).values({
        certificateId: c.id,
        kind: "superseded",
        detail: `Grade under ${c.definition.code} ${c.definition.version} changed from ${GRADE_LABEL[c.payload.grade]} to ${GRADE_LABEL[own]} on re-evaluation`,
        actorId: opts.actorId,
      });
    }

    const band = result.scoreBand !== result.awardedGrade ? ` (score in the ${GRADE_LABEL[result.scoreBand]} range)` : "";
    await tx.insert(activityLog).values({
      kind: "evaluation",
      deviceId: device.id,
      text: gradeChanged
        ? `${device.name} re-evaluated: ${GRADE_LABEL[previousGrade!]} → ${GRADE_LABEL[result.awardedGrade]}, score ${result.total.toFixed(1)}`
        : `${device.name} evaluated: ${result.total.toFixed(1)}, ${GRADE_LABEL[result.awardedGrade]}${band}`,
      actorId: opts.actorId,
    });

    return { evaluation: { ...result, id: row.id }, previousGrade, gradeChanged, supersededCertificates };
  });
}

export async function getEvaluation(db: Db, id: string): Promise<StoredEvaluation | null> {
  const [row] = await db
    .select({ id: evaluations.id, result: evaluations.result, createdAt: evaluations.createdAt, slug: devices.slug })
    .from(evaluations)
    .innerJoin(devices, eq(devices.id, evaluations.deviceId))
    .where(eq(evaluations.id, id))
    .limit(1);
  if (!row) return null;
  return { ...row.result, id: row.id, deviceSlug: row.slug, createdAt: row.createdAt.toISOString() };
}
