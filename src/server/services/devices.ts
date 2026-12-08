import { and, asc, desc, eq, inArray, isNotNull, isNull, type SQL } from "drizzle-orm";
import type { DeviceCategory, EvaluationResult, EvidenceLevel, GradeKey, SpecSnapshot } from "@/engine/types";
import type { CertificatePayload } from "@/engine/certificate";
import type { Db } from "../db/client";
import { certificates, devices, deviceSpecs, evaluations, evidence, vendors } from "../db/schema";
import { evidenceRowLevel, toSpecSnapshot } from "./mappers";

export interface DeviceSummary {
  slug: string;
  name: string;
  vendor: string;
  category: DeviceCategory;
  priceUsd: number;
  soc: string;
  npuTops: number | null;
  ramGb: number | null;
  score: number | null;
  scoreBand: GradeKey | null;
  awardedGrade: GradeKey | null;
  certificateCode: string | null;
  /** The highest grade the score reached but the gates withheld, with the failing gate labels; null when graded at the score band. */
  heldBack: { grade: GradeKey; gates: string[] } | null;
}

export interface DeviceFilter {
  category?: DeviceCategory;
  grade?: GradeKey;
  q?: string;
  /** Internal: staff lists include archived devices. The public API never sets it. */
  includeArchived?: boolean;
}

export interface EvidenceRow {
  id: string;
  type: "spec_sheet" | "security_attestation" | "npu_benchmark";
  title: string;
  issuer: string | null;
  url: string | null;
  status: "submitted" | "pending" | "verified" | "rejected";
  verifiedBy: "manufacturer" | "lab" | "name_standard" | null;
  verifiedAt: string | null;
  demo: boolean;
  notes: string | null;
  level: EvidenceLevel;
}

export interface CertificateView {
  code: string;
  grade: GradeKey;
  score: number;
  issuedAt: string;
  expiresAt: string;
  status: "active" | "superseded" | "revoked";
  fingerprint: string;
  /** The framework version this certificate was judged under, e.g. "NSF 1.0". */
  framework: string;
  payload: CertificatePayload;
}

export type SpecDetail = SpecSnapshot & Omit<typeof deviceSpecs.$inferSelect, "deviceId">;

export interface DeviceDetail extends DeviceSummary {
  id: string;
  model: string;
  os: string;
  config: string | null;
  summary: string | null;
  archivedAt: string | null;
  releaseYear: number;
  priceDate: string;
  priceSourceUrl: string | null;
  priceNote: string | null;
  vendorWebsite: string | null;
  spec: SpecDetail;
  evidence: EvidenceRow[];
  evaluation: (EvaluationResult & { id: string; createdAt: string }) | null;
  certificate: CertificateView | null;
}

/** Displayed facts come from the sealed payload, never from the editable column copies. */
export function toCertificateView(c: typeof certificates.$inferSelect): CertificateView {
  return {
    code: c.payload.code,
    grade: c.payload.grade,
    score: c.payload.score,
    issuedAt: c.payload.issuedAt,
    expiresAt: c.payload.expiresAt,
    status: c.status,
    fingerprint: c.fingerprint,
    framework: `${c.payload.frameworkCode} ${c.payload.frameworkVersion}`,
    payload: c.payload,
  };
}

export function toEvidenceRow(e: typeof evidence.$inferSelect): EvidenceRow {
  return {
    id: e.id,
    type: e.type,
    title: e.title,
    issuer: e.issuer,
    url: e.url,
    status: e.status,
    verifiedBy: e.verifiedBy,
    verifiedAt: e.verifiedAt?.toISOString() ?? null,
    demo: e.demo,
    notes: e.notes,
    level: evidenceRowLevel(e),
  };
}

const EVIDENCE_ORDER = { spec_sheet: 0, security_attestation: 1, npu_benchmark: 2 } as const;

async function baseRows(db: Db, where?: SQL) {
  const q = db
    .select({ device: devices, vendor: vendors, spec: deviceSpecs, evaluation: evaluations })
    .from(devices)
    .innerJoin(vendors, eq(vendors.id, devices.vendorId))
    .innerJoin(deviceSpecs, eq(deviceSpecs.deviceId, devices.id))
    .leftJoin(evaluations, and(eq(evaluations.deviceId, devices.id), eq(evaluations.status, "completed")))
    .orderBy(asc(devices.name));
  return where ? q.where(where) : q;
}

async function activeCertificates(db: Db, deviceIds: string[]) {
  if (deviceIds.length === 0) return new Map<string, typeof certificates.$inferSelect>();
  const rows = await db
    .select()
    .from(certificates)
    .where(and(inArray(certificates.deviceId, deviceIds), eq(certificates.status, "active")))
    .orderBy(desc(certificates.createdAt));
  const map = new Map<string, typeof certificates.$inferSelect>();
  for (const r of rows) if (!map.has(r.deviceId)) map.set(r.deviceId, r);
  return map;
}

function summarize(r: Awaited<ReturnType<typeof baseRows>>[number], certCode: string | null): DeviceSummary {
  const held = r.evaluation?.result.heldBackBy[0];
  return {
    slug: r.device.slug,
    name: r.device.name,
    vendor: r.vendor.name,
    category: r.device.category,
    priceUsd: r.device.priceUsd,
    soc: r.spec.soc,
    npuTops: r.spec.npuTops,
    ramGb: r.spec.ramGb,
    score: r.evaluation?.totalScore ?? null,
    scoreBand: r.evaluation?.scoreBand ?? null,
    awardedGrade: r.evaluation?.awardedGrade ?? null,
    certificateCode: certCode,
    heldBack: held ? { grade: held.grade, gates: held.gates.map((g) => g.label) } : null,
  };
}

/** The list filters, applied to summaries already loaded (so a page can count and filter from one query). */
export function filterDevices(list: DeviceSummary[], f: DeviceFilter = {}): DeviceSummary[] {
  const q = f.q?.trim().toLowerCase();
  return list
    .filter((d) => (f.category ? d.category === f.category : true))
    .filter((d) => (f.grade ? d.awardedGrade === f.grade : true))
    .filter((d) => (q ? `${d.name} ${d.vendor} ${d.soc}`.toLowerCase().includes(q) : true));
}

export async function listDevices(db: Db, f: DeviceFilter = {}): Promise<DeviceSummary[]> {
  const rows = await baseRows(
    db,
    and(f.category ? eq(devices.category, f.category) : undefined, f.includeArchived ? undefined : isNull(devices.archivedAt)),
  );
  const certs = await activeCertificates(db, rows.map((r) => r.device.id));
  return filterDevices(
    rows.map((r) => summarize(r, certs.get(r.device.id)?.code ?? null)),
    f,
  );
}

/** The archived devices among `slugs`, to explain why a saved selection or an old link lost them. */
export async function findArchived(db: Db, slugs: string[]): Promise<{ slug: string; name: string }[]> {
  if (slugs.length === 0) return [];
  return db.select({ slug: devices.slug, name: devices.name }).from(devices).where(and(inArray(devices.slug, slugs), isNotNull(devices.archivedAt)));
}

export async function getDevice(db: Db, slug: string): Promise<DeviceDetail | null> {
  const [r] = await baseRows(db, eq(devices.slug, slug));
  if (!r) return null;
  const certs = await activeCertificates(db, [r.device.id]);
  const cert = certs.get(r.device.id) ?? null;
  const ev = await db.select().from(evidence).where(eq(evidence.deviceId, r.device.id));
  const { deviceId: _omit, ...specRest } = r.spec;
  void _omit;

  return {
    ...summarize(r, cert?.code ?? null),
    id: r.device.id,
    model: r.device.model,
    os: r.device.os,
    config: r.device.config,
    summary: r.device.summary,
    archivedAt: r.device.archivedAt?.toISOString() ?? null,
    releaseYear: r.device.releaseYear,
    priceDate: r.device.priceDate,
    priceSourceUrl: r.device.priceSourceUrl,
    priceNote: r.device.priceNote,
    vendorWebsite: r.vendor.website,
    spec: { ...specRest, ...toSpecSnapshot(r.spec, r.device.category) },
    evidence: ev.map(toEvidenceRow).sort((a, b) => EVIDENCE_ORDER[a.type] - EVIDENCE_ORDER[b.type]),
    evaluation: r.evaluation ? { ...r.evaluation.result, id: r.evaluation.id, createdAt: r.evaluation.createdAt.toISOString() } : null,
    certificate: cert ? toCertificateView(cert) : null,
  };
}
