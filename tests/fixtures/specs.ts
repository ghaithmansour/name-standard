import type { EvidenceLevels, SpecSnapshot } from "@/engine/types";

export const SPEC_KEYS: (keyof SpecSnapshot)[] = [
  "category", "architecture", "cpuCores", "cpuMaxGhz", "npuTops", "platformTops", "gpuClass", "ramGb",
  "ramType", "storageGb", "weightKg", "batteryLifeHours", "aiPlatform", "rootOfTrust", "secureBoot",
  "securedCore", "fingerprint", "irCamera", "selfEncryptingDrive", "securitySuite", "remoteMgmt",
  "zeroTouch", "biosRemoteMgmt", "mdmSupported", "warrantyStdYears", "warrantyMaxYears", "milStd810h", "epeat",
];

export function baseSpec(overrides: Partial<SpecSnapshot> = {}): SpecSnapshot {
  return {
    category: "ai_laptop",
    architecture: "arm",
    cpuCores: null,
    cpuMaxGhz: null,
    npuTops: null,
    platformTops: null,
    gpuClass: null,
    ramGb: null,
    ramType: null,
    storageGb: null,
    weightKg: null,
    batteryLifeHours: null,
    aiPlatform: null,
    rootOfTrust: null,
    secureBoot: null,
    securedCore: null,
    fingerprint: null,
    irCamera: null,
    selfEncryptingDrive: null,
    securitySuite: null,
    remoteMgmt: null,
    zeroTouch: null,
    biosRemoteMgmt: null,
    mdmSupported: null,
    warrantyStdYears: null,
    warrantyMaxYears: null,
    milStd810h: null,
    epeat: null,
    ...overrides,
  };
}

/** A spec at or beyond every NSF 1.0 maximum. */
export function maxSpec(): SpecSnapshot {
  return baseSpec({
    cpuCores: 32, cpuMaxGhz: 6, npuTops: 200, platformTops: 2000, gpuClass: "workstation", ramGb: 256,
    ramType: "lpddr5x", storageGb: 8192, weightKg: 0.8, batteryLifeHours: 30, aiPlatform: "copilot_plus",
    rootOfTrust: "pluton", secureBoot: true, securedCore: true, fingerprint: true, irCamera: true,
    selfEncryptingDrive: true, securitySuite: "Suite", remoteMgmt: "intel_vpro_enterprise", zeroTouch: true,
    biosRemoteMgmt: true, mdmSupported: true, warrantyStdYears: 5, warrantyMaxYears: 5, milStd810h: true, epeat: "gold",
  });
}

export const allVerified: EvidenceLevels = { spec_sheet: "lab", security_attestation: "lab", npu_benchmark: "lab" };
export const noEvidence: EvidenceLevels = { spec_sheet: "none", security_attestation: "none", npu_benchmark: "none" };
