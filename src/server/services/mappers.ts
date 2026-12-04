import type { DeviceCategory, EvidenceLevel, EvidenceLevels, SpecSnapshot } from "@/engine/types";
import { EVIDENCE_TYPES } from "@/engine/types";
import type { deviceSpecs, evidence } from "../db/schema";

type SpecRow = typeof deviceSpecs.$inferSelect;
type EvidenceRow = typeof evidence.$inferSelect;

/** The exact fields an evaluation reads, taken from the stored spec row. */
export function toSpecSnapshot(row: SpecRow, category: DeviceCategory): SpecSnapshot {
  return {
    category,
    architecture: row.architecture,
    cpuCores: row.cpuCores,
    cpuMaxGhz: row.cpuMaxGhz,
    npuTops: row.npuTops,
    platformTops: row.platformTops,
    gpuClass: row.gpuClass,
    ramGb: row.ramGb,
    ramType: row.ramType,
    storageGb: row.storageGb,
    weightKg: row.weightKg,
    batteryLifeHours: row.batteryLifeHours,
    aiPlatform: row.aiPlatform,
    rootOfTrust: row.rootOfTrust,
    secureBoot: row.secureBoot,
    securedCore: row.securedCore,
    fingerprint: row.fingerprint,
    irCamera: row.irCamera,
    selfEncryptingDrive: row.selfEncryptingDrive,
    securitySuite: row.securitySuite,
    remoteMgmt: row.remoteMgmt,
    zeroTouch: row.zeroTouch,
    biosRemoteMgmt: row.biosRemoteMgmt,
    mdmSupported: row.mdmSupported,
    warrantyStdYears: row.warrantyStdYears,
    warrantyMaxYears: row.warrantyMaxYears,
    milStd810h: row.milStd810h,
    epeat: row.epeat,
  };
}

const RANK: Record<EvidenceLevel, number> = { none: 0, submitted: 1, manufacturer: 2, lab: 3 };

export function evidenceRowLevel(row: Pick<EvidenceRow, "status" | "verifiedBy">): EvidenceLevel {
  if (row.status === "verified") return row.verifiedBy === "manufacturer" ? "manufacturer" : "lab";
  if (row.status === "submitted" || row.status === "pending") return "submitted";
  return "none";
}

/** Best evidence level per type; absent or rejected evidence is "none". */
export function toEvidenceLevels(rows: Pick<EvidenceRow, "type" | "status" | "verifiedBy">[]): EvidenceLevels {
  const levels = Object.fromEntries(EVIDENCE_TYPES.map((t) => [t, "none"])) as EvidenceLevels;
  for (const r of rows) {
    const l = evidenceRowLevel(r);
    if (RANK[l] > RANK[levels[r.type]]) levels[r.type] = l;
  }
  return levels;
}

export const osFamily = (os: string): "windows" | "macos" => (/^macos/i.test(os) ? "macos" : "windows");
