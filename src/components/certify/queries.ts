import "server-only";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { verifyCertificate, type CertificateState } from "@/engine/certificate";
import type { EvidenceType, GradeKey } from "@/engine/types";
import type { Db } from "@/server/db/client";
import { certificates, devices, evidence } from "@/server/db/schema";
import { todayIso } from "@/server/services/certificates";
import { toCertificateView } from "@/server/services/devices";

/** Cross-device lists for the Certify page; the services only read one device at a time. */

export interface QueueItem {
  id: string;
  type: EvidenceType;
  title: string;
  issuer: string | null;
  status: "submitted" | "pending";
  demo: boolean;
  submittedAt: string;
  deviceSlug: string;
  deviceName: string;
}

const TYPE_ORDER: Record<EvidenceType, number> = { spec_sheet: 0, security_attestation: 1, npu_benchmark: 2 };

/** Evidence waiting for a decision (submitted or pending review), grouped by device. */
export async function listEvidenceQueue(db: Db): Promise<QueueItem[]> {
  const rows = await db
    .select({ e: evidence, slug: devices.slug, name: devices.name })
    .from(evidence)
    .innerJoin(devices, eq(devices.id, evidence.deviceId))
    .where(inArray(evidence.status, ["submitted", "pending"]))
    .orderBy(asc(devices.name));
  return rows
    .map((r) => ({
      id: r.e.id,
      type: r.e.type,
      title: r.e.title,
      issuer: r.e.issuer,
      status: r.e.status as QueueItem["status"],
      demo: r.e.demo,
      submittedAt: r.e.createdAt.toISOString(),
      deviceSlug: r.slug,
      deviceName: r.name,
    }))
    .sort((a, b) => a.deviceName.localeCompare(b.deviceName) || TYPE_ORDER[a.type] - TYPE_ORDER[b.type]);
}

export interface RegistryRow {
  code: string;
  deviceSlug: string;
  deviceName: string;
  grade: GradeKey;
  score: number;
  issuedAt: string;
  expiresAt: string;
  status: "active" | "superseded" | "revoked";
  /** Verification state, computed without logging a public lookup. */
  state: CertificateState;
}

/** Every certificate, newest first, with its facts read from the sealed payload. */
export async function listCertificateRegistry(db: Db, today: string = todayIso()): Promise<RegistryRow[]> {
  const rows = await db
    .select({ cert: certificates, slug: devices.slug, name: devices.name })
    .from(certificates)
    .innerJoin(devices, eq(devices.id, certificates.deviceId))
    .orderBy(desc(certificates.createdAt));
  return rows.map(({ cert: c, slug, name }) => {
    const view = toCertificateView(c);
    const { state } = verifyCertificate(
      { payload: c.payload, fingerprint: c.fingerprint, status: c.status, columns: { code: c.code, grade: c.grade, score: c.score, issuedAt: c.issuedAt, expiresAt: c.expiresAt } },
      today,
    );
    return {
      code: view.code,
      deviceSlug: slug,
      deviceName: name,
      grade: view.grade,
      score: view.score,
      issuedAt: view.issuedAt,
      expiresAt: view.expiresAt,
      status: view.status,
      state,
    };
  });
}
