import { and, desc, eq } from "drizzle-orm";
import { EVIDENCE_TYPE_LABEL } from "@/engine/labels";
import { scoredFieldsChanged } from "@/engine/spec-fields";
import type { GradeKey } from "@/engine/types";
import { slugify } from "@/lib/format";
import type { Staff } from "../auth/staff";
import type { Db } from "../db/client";
import { activityLog, devices, deviceSpecs, evaluations, evidence, vendors } from "../db/schema";
import { NotFoundError, ValidationError } from "../errors";
import type { z } from "zod";
import { deviceSlugSchema, evidenceInputSchema, type DeviceInput } from "../validation";
import { runEvaluation } from "./evaluations";
import { listDevices, toEvidenceRow, type DeviceSummary, type EvidenceRow } from "./devices";
import { toSpecSnapshot } from "./mappers";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

async function resolveVendor(tx: Tx, vendor: DeviceInput["vendor"]): Promise<{ id: string; name: string }> {
  if ("id" in vendor) {
    const [found] = await tx.select({ id: vendors.id, name: vendors.name }).from(vendors).where(eq(vendors.id, vendor.id));
    if (!found) throw new ValidationError("That manufacturer no longer exists. Pick another or add it by name.");
    return found;
  }
  const slug = slugify(vendor.name);
  if (!slug) throw new ValidationError("The manufacturer name needs at least one letter or digit.");
  const [existing] = await tx.select({ id: vendors.id, name: vendors.name }).from(vendors).where(eq(vendors.slug, slug));
  if (existing) return existing;
  const [created] = await tx
    .insert(vendors)
    .values({ slug, name: vendor.name, country: vendor.country, website: vendor.website })
    .onConflictDoNothing({ target: vendors.slug })
    .returning({ id: vendors.id, name: vendors.name });
  if (created) return created;
  // Another request added the same manufacturer between the check and the insert.
  const [winner] = await tx.select({ id: vendors.id, name: vendors.name }).from(vendors).where(eq(vendors.slug, slug));
  return winner;
}

const deviceColumns = (input: DeviceInput, vendorId: string) => ({
  vendorId,
  name: input.name,
  model: input.model,
  category: input.category,
  releaseYear: input.releaseYear,
  os: input.os,
  config: input.config,
  priceUsd: input.priceUsd,
  priceDate: input.priceDate,
  priceSourceUrl: input.priceSourceUrl,
  priceNote: input.priceNote,
  summary: input.summary,
});

async function note(tx: Tx, actor: Staff, kind: string, deviceId: string, text: string) {
  await tx.insert(activityLog).values({ kind, deviceId, text: `${actor.displayName} ${text}`, actorId: actor.id });
}

export async function createDevice(db: Db, actor: Staff, input: DeviceInput & { slug: string }) {
  const slugCheck = deviceSlugSchema.safeParse(input.slug);
  if (!slugCheck.success) throw new ValidationError(slugCheck.error.issues[0].message);
  const slug = slugCheck.data;

  return db.transaction(async (tx) => {
    const [taken] = await tx.select({ name: devices.name }).from(devices).where(eq(devices.slug, slug));
    if (taken) throw new ValidationError(`The address ${slug} is already used by ${taken.name}.`);

    const vendor = await resolveVendor(tx, input.vendor);
    const [device] = await tx
      .insert(devices)
      .values({ slug, ...deviceColumns(input, vendor.id) })
      .onConflictDoNothing({ target: devices.slug })
      .returning({ id: devices.id });
    if (!device) {
      // Another request took the address between the check and the insert.
      const [holder] = await tx.select({ name: devices.name }).from(devices).where(eq(devices.slug, slug));
      throw new ValidationError(`The address ${slug} is already used by ${holder?.name ?? "another device"}.`);
    }
    await tx.insert(deviceSpecs).values({ deviceId: device.id, ...input.spec });
    await tx.insert(evidence).values({
      deviceId: device.id,
      type: "spec_sheet",
      title: EVIDENCE_TYPE_LABEL.spec_sheet,
      issuer: vendor.name,
      url: input.spec.sourceUrls[0],
      status: "submitted",
      demo: false,
    });
    await note(tx, actor, "device", device.id, `added ${input.name}`);
    const { evaluation } = await runEvaluation(tx as unknown as Db, slug, { actorId: actor.id });
    return { slug, evaluation };
  });
}

interface ScoreGrade {
  score: number;
  grade: GradeKey;
}

export async function updateDevice(
  db: Db,
  actor: Staff,
  slug: string,
  input: DeviceInput,
): Promise<{ scoredChange: boolean; before: ScoreGrade | null; after: ScoreGrade | null }> {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select({ id: devices.id, category: devices.category, spec: deviceSpecs })
      .from(devices)
      .innerJoin(deviceSpecs, eq(deviceSpecs.deviceId, devices.id))
      .where(eq(devices.slug, slug))
      .for("update", { of: devices });
    if (!current) throw new NotFoundError(`Device ${slug} was not found.`);

    const vendor = await resolveVendor(tx, input.vendor);
    const beforeSnapshot = toSpecSnapshot(current.spec, current.category);
    const afterSnapshot = toSpecSnapshot({ deviceId: current.id, ...input.spec }, input.category);
    const scoredChange = scoredFieldsChanged(beforeSnapshot, afterSnapshot).length > 0;

    const [prev] = await tx
      .select({ score: evaluations.totalScore, grade: evaluations.awardedGrade })
      .from(evaluations)
      .where(and(eq(evaluations.deviceId, current.id), eq(evaluations.status, "completed")))
      .orderBy(desc(evaluations.createdAt))
      .limit(1);

    await tx.update(devices).set(deviceColumns(input, vendor.id)).where(eq(devices.id, current.id));
    await tx.update(deviceSpecs).set(input.spec).where(eq(deviceSpecs.deviceId, current.id));

    let before: ScoreGrade | null = null;
    let after: ScoreGrade | null = null;
    if (scoredChange) {
      const { evaluation } = await runEvaluation(tx as unknown as Db, slug, { actorId: actor.id });
      before = prev ? { score: prev.score, grade: prev.grade } : null;
      after = { score: evaluation.total, grade: evaluation.awardedGrade };
    }
    await note(
      tx,
      actor,
      "device",
      current.id,
      before && after ? `edited ${input.name} (re-scored ${before.score.toFixed(1)} → ${after.score.toFixed(1)})` : `edited ${input.name}`,
    );
    return { scoredChange, before, after };
  });
}

export async function setDeviceArchived(db: Db, actor: Staff, slug: string, archived: boolean): Promise<void> {
  await db.transaction(async (tx) => {
    const [device] = await tx.select({ id: devices.id, name: devices.name, archivedAt: devices.archivedAt }).from(devices).where(eq(devices.slug, slug)).for("update");
    if (!device) throw new NotFoundError(`Device ${slug} was not found.`);
    if (Boolean(device.archivedAt) === archived) return;
    await tx.update(devices).set({ archivedAt: archived ? new Date() : null }).where(eq(devices.id, device.id));
    await note(tx, actor, "device", device.id, `${archived ? "archived" : "restored"} ${device.name}`);
  });
}

export async function addEvidence(db: Db, actor: Staff, slug: string, raw: z.input<typeof evidenceInputSchema>) {
  const input = evidenceInputSchema.parse(raw);
  return db.transaction(async (tx) => {
    const [device] = await tx.select({ id: devices.id, name: devices.name }).from(devices).where(eq(devices.slug, slug));
    if (!device) throw new NotFoundError(`Device ${slug} was not found.`);
    const title = input.title ?? EVIDENCE_TYPE_LABEL[input.type];
    const [row] = await tx
      .insert(evidence)
      .values({ deviceId: device.id, type: input.type, title, issuer: input.issuer, url: input.url, sha256: input.sha256, notes: input.notes, status: "submitted" })
      .returning();
    await note(tx, actor, "evidence", device.id, `added ${title} for ${device.name}`);
    const reevaluation = await runEvaluation(tx as unknown as Db, slug, { actorId: actor.id });
    return { evidence: toEvidenceRow(row) as EvidenceRow, reevaluation };
  });
}

/** The staff catalogue list: like the public list, optionally with archived devices, each flagged. */
export async function listCatalogue(db: Db, f: { includeArchived?: boolean; q?: string } = {}): Promise<(DeviceSummary & { archived: boolean })[]> {
  const list = await listDevices(db, { q: f.q, includeArchived: f.includeArchived });
  const archived = new Set(
    (await db.select({ slug: devices.slug, archivedAt: devices.archivedAt }).from(devices)).filter((d) => d.archivedAt).map((d) => d.slug),
  );
  return list.map((d) => ({ ...d, archived: archived.has(d.slug) }));
}
