import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { compareDevices, CompareError, type Comparison } from "@/engine/compare";
import { recommend, type DecisionCandidate, type DecisionProfile, type DecisionResult, type OrgType } from "@/engine/decision";
import { analyzeProcurement, type ProcurementInput, type ProcurementResult } from "@/engine/procurement";
import type { GradeKey } from "@/engine/types";
import type { Db } from "../db/client";
import { devices, deviceSpecs, evaluations, procurementRequests, recommendationRuns, vendors } from "../db/schema";
import { NotFoundError } from "../errors";
import { osFamily, toSpecSnapshot } from "./mappers";

type Candidate = DecisionCandidate & { vendor: string };

/** Devices with their current evaluation, shaped for the decision, compare and procurement engines. */
export async function loadCandidates(db: Db, slugs?: string[]): Promise<Candidate[]> {
  const rows = await db
    .select({ device: devices, vendor: vendors.name, spec: deviceSpecs, evaluation: evaluations })
    .from(devices)
    .innerJoin(vendors, eq(vendors.id, devices.vendorId))
    .innerJoin(deviceSpecs, eq(deviceSpecs.deviceId, devices.id))
    .innerJoin(evaluations, and(eq(evaluations.deviceId, devices.id), eq(evaluations.status, "completed")))
    .where(and(isNull(devices.archivedAt), slugs ? inArray(devices.slug, slugs) : undefined));
  return rows.map((r) => ({
    slug: r.device.slug,
    name: r.device.name,
    vendor: r.vendor,
    os: osFamily(r.device.os),
    priceUsd: r.device.priceUsd,
    spec: toSpecSnapshot(r.spec, r.device.category),
    evaluation: r.evaluation.result,
  }));
}

export async function compareBySlugs(db: Db, slugs: string[], baselineSlug?: string): Promise<Comparison> {
  const found = await loadCandidates(db, slugs);
  const bySlug = new Map(found.map((c) => [c.slug, c]));
  const missing = slugs.find((s) => !bySlug.has(s));
  if (missing) throw new CompareError(`Unknown device: ${missing}`);
  return compareDevices(slugs.map((s) => bySlug.get(s)!), baselineSlug);
}

export type RecommendationResponse = DecisionResult & {
  id: string;
  devices: Record<string, { name: string; vendor: string; priceUsd: number; grade: GradeKey; score: number }>;
};

export async function recommendForProfile(db: Db, profile: DecisionProfile): Promise<RecommendationResponse> {
  const candidates = await loadCandidates(db);
  const result = recommend(profile, candidates);
  const [run] = await db
    .insert(recommendationRuns)
    .values({ profile: profile as unknown as Record<string, unknown>, result: result as unknown as Record<string, unknown> })
    .returning({ id: recommendationRuns.id });
  const deviceMap = Object.fromEntries(
    candidates.map((c) => [c.slug, { name: c.name, vendor: c.vendor, priceUsd: c.priceUsd, grade: c.evaluation.awardedGrade, score: c.evaluation.total }]),
  );
  return { ...result, id: run.id, devices: deviceMap };
}

export interface ProcurementRequestInput extends ProcurementInput {
  title: string;
  organization: string;
  orgType: OrgType;
}

export type StoredProcurement = ProcurementResult & { id: string; request: ProcurementRequestInput; createdAt: string };

export async function analyzeProcurementRequest(db: Db, req: ProcurementRequestInput): Promise<ProcurementResult & { id: string }> {
  const result = analyzeProcurement(req, await loadCandidates(db));
  const [row] = await db
    .insert(procurementRequests)
    .values({
      title: req.title,
      organization: req.organization,
      orgType: req.orgType,
      quantity: req.quantity,
      budgetUsd: req.budgetUsd,
      horizonYears: req.horizonYears,
      input: req as unknown as Record<string, unknown>,
      result: result as unknown as Record<string, unknown>,
    })
    .returning({ id: procurementRequests.id });
  return { ...result, id: row.id };
}

export async function getProcurementRequest(db: Db, id: string): Promise<StoredProcurement> {
  const [row] = await db.select().from(procurementRequests).where(eq(procurementRequests.id, id)).limit(1);
  if (!row) throw new NotFoundError(`Procurement analysis ${id} was not found.`);
  return {
    ...(row.result as unknown as ProcurementResult),
    id: row.id,
    request: row.input as unknown as ProcurementRequestInput,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listProcurementRequests(db: Db, limit = 10) {
  const rows = await db.select().from(procurementRequests).orderBy(desc(procurementRequests.createdAt)).limit(limit);
  return rows.map((r) => ({ id: r.id, title: r.title, organization: r.organization, quantity: r.quantity, budgetUsd: r.budgetUsd, createdAt: r.createdAt.toISOString() }));
}
