import { eq } from "drizzle-orm";
import { EVIDENCE_LEVEL_LABEL } from "@/engine/labels";
import type { Db } from "../db/client";
import { activityLog, devices, evidence } from "../db/schema";
import { NotFoundError, ValidationError } from "../errors";
import { toEvidenceRow, type EvidenceRow } from "./devices";
import { runEvaluation } from "./evaluations";
import { evidenceRowLevel } from "./mappers";

export interface EvidencePatch {
  status: "submitted" | "pending" | "verified" | "rejected";
  verifiedBy?: "manufacturer" | "lab" | "name_standard";
}

const STATUS_TEXT = { submitted: "submitted", pending: "pending review", rejected: "rejected" } as const;

/** Change an evidence item's status, then re-evaluate the device so its grade reflects the evidence. */
export async function updateEvidence(db: Db, id: string, patch: EvidencePatch, actorId?: string): Promise<{ evidence: EvidenceRow; reevaluation: Awaited<ReturnType<typeof runEvaluation>> }> {
  if (patch.status === "verified" && !patch.verifiedBy) throw new ValidationError("Say who verified the evidence: manufacturer, lab or name_standard.");

  const [row] = await db
    .select({ evidence, deviceSlug: devices.slug, deviceName: devices.name })
    .from(evidence)
    .innerJoin(devices, eq(devices.id, evidence.deviceId))
    .where(eq(evidence.id, id))
    .limit(1);
  if (!row) throw new NotFoundError(`Evidence ${id} was not found.`);

  const verified = patch.status === "verified";
  const [updated] = await db
    .update(evidence)
    .set({ status: patch.status, verifiedBy: verified ? patch.verifiedBy! : null, verifiedAt: verified ? new Date() : null })
    .where(eq(evidence.id, id))
    .returning();

  const what = verified ? EVIDENCE_LEVEL_LABEL[evidenceRowLevel(updated)] : STATUS_TEXT[patch.status as keyof typeof STATUS_TEXT];
  await db.insert(activityLog).values({
    kind: "evidence",
    deviceId: updated.deviceId,
    text: `${row.deviceName}: ${updated.title.replace(/^Demo evidence — /, "")} ${what}`,
    actorId,
  });

  const reevaluation = await runEvaluation(db, row.deviceSlug, { actorId });
  return { evidence: toEvidenceRow(updated), reevaluation };
}
