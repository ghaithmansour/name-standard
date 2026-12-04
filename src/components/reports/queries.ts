import "server-only";
import { desc, eq, inArray } from "drizzle-orm";
import type { GradeKey } from "@/engine/types";
import type { Db } from "@/server/db/client";
import { certificates, devices, procurementRequests, reportLog } from "@/server/db/schema";

export type ReportKind = (typeof reportLog.$inferSelect)["kind"];

export interface ReportLogEntry {
  id: string;
  kind: ReportKind;
  /** What the report is about, in readable form (device names, analysis title, certificate code). */
  subject: string;
  sha256: string;
  createdAt: string;
}

export interface CertificateOption {
  code: string;
  deviceName: string;
  grade: GradeKey;
  score: number;
  expiresAt: string;
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : typeof v === "string" ? [v] : []);

/** The latest generated reports, newest first, with their subjects resolved to names. */
export async function reportLogEntries(db: Db, limit = 20): Promise<ReportLogEntry[]> {
  const rows = await db.select().from(reportLog).orderBy(desc(reportLog.createdAt), desc(reportLog.id)).limit(limit);
  if (rows.length === 0) return [];

  const slugs = new Set<string>();
  const analysisIds = new Set<string>();
  const codes = new Set<string>();
  for (const r of rows) {
    if (r.kind === "evaluation") strings(r.subject.slug).forEach((s) => slugs.add(s));
    if (r.kind === "comparison") strings(r.subject.slugs).forEach((s) => slugs.add(s));
    if (r.kind === "procurement") strings(r.subject.id).forEach((s) => analysisIds.add(s));
    if (r.kind === "certificate") strings(r.subject.code).forEach((s) => codes.add(s));
  }

  const [deviceRows, analysisRows, certificateRows] = await Promise.all([
    slugs.size ? db.select({ slug: devices.slug, name: devices.name }).from(devices).where(inArray(devices.slug, [...slugs])) : [],
    analysisIds.size ? db.select({ id: procurementRequests.id, title: procurementRequests.title }).from(procurementRequests).where(inArray(procurementRequests.id, [...analysisIds])) : [],
    codes.size ? db.select({ code: certificates.code, payload: certificates.payload }).from(certificates).where(inArray(certificates.code, [...codes])) : [],
  ]);
  const deviceName = new Map(deviceRows.map((d) => [d.slug, d.name]));
  const analysisTitle = new Map(analysisRows.map((a) => [a.id, a.title]));
  const certDevice = new Map(certificateRows.map((c) => [c.code, c.payload.deviceName]));
  const name = (slug: string) => deviceName.get(slug) ?? slug;

  return rows.map((r) => {
    let subject: string;
    switch (r.kind) {
      case "evaluation":
        subject = strings(r.subject.slug).map(name).join(", ");
        break;
      case "comparison":
        subject = strings(r.subject.slugs).map(name).join(" · ");
        break;
      case "procurement":
        subject = strings(r.subject.id).map((id) => analysisTitle.get(id) ?? "Procurement analysis (removed)").join(", ");
        break;
      case "certificate":
        subject = strings(r.subject.code)
          .map((code) => (certDevice.has(code) ? `${code} · ${certDevice.get(code)}` : code))
          .join(", ");
        break;
    }
    return { id: r.id, kind: r.kind, subject, sha256: r.sha256, createdAt: r.createdAt.toISOString() };
  });
}

/** Certificates currently in force, newest first. Displayed facts come from the sealed payload. */
export async function activeCertificateOptions(db: Db): Promise<CertificateOption[]> {
  const rows = await db
    .select({ payload: certificates.payload })
    .from(certificates)
    .where(eq(certificates.status, "active"))
    .orderBy(desc(certificates.createdAt));
  return rows.map(({ payload: p }) => ({ code: p.code, deviceName: p.deviceName, grade: p.grade, score: p.score, expiresAt: p.expiresAt }));
}
