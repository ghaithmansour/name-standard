import type { Normalizer, SpecSnapshot } from "./types";

export type FieldKind = "number" | "boolean" | "enum" | "text";

export interface SpecFieldInfo {
  label: string;
  kind: FieldKind;
  values?: readonly string[];
  unit?: string;
}

/** Every spec field a criterion or gate can read. Typed as a Record so a missing key is a type error. */
export const SPEC_FIELDS: Record<keyof SpecSnapshot, SpecFieldInfo> = {
  category: { label: "Device category", kind: "enum", values: ["ai_laptop", "ai_workstation", "ai_desktop", "ai_2in1"] },
  architecture: { label: "Processor architecture", kind: "enum", values: ["x86", "arm"] },
  cpuCores: { label: "CPU cores", kind: "number", unit: "cores" },
  cpuMaxGhz: { label: "Peak CPU clock", kind: "number", unit: "GHz" },
  npuTops: { label: "NPU throughput", kind: "number", unit: "TOPS" },
  platformTops: { label: "Platform AI throughput", kind: "number", unit: "TOPS" },
  gpuClass: { label: "Graphics class", kind: "enum", values: ["integrated", "integrated_high", "discrete", "workstation"] },
  ramGb: { label: "Memory capacity", kind: "number", unit: "GB" },
  ramType: { label: "Memory technology", kind: "text" },
  storageGb: { label: "Storage capacity", kind: "number", unit: "GB" },
  weightKg: { label: "Weight", kind: "number", unit: "kg" },
  batteryLifeHours: { label: "Battery life (claimed)", kind: "number", unit: "hours" },
  aiPlatform: { label: "On-device AI platform", kind: "enum", values: ["copilot_plus", "apple_intelligence", "none"] },
  rootOfTrust: { label: "Hardware root of trust", kind: "enum", values: ["pluton", "dtpm2", "ftpm2", "secure_enclave", "none"] },
  secureBoot: { label: "Secure boot", kind: "boolean" },
  securedCore: { label: "Secured-core PC", kind: "boolean" },
  fingerprint: { label: "Fingerprint reader", kind: "boolean" },
  irCamera: { label: "IR face sign-in", kind: "boolean" },
  selfEncryptingDrive: { label: "Hardware drive encryption", kind: "boolean" },
  securitySuite: { label: "Vendor security suite", kind: "text" },
  remoteMgmt: {
    label: "Remote management platform",
    kind: "enum",
    values: ["intel_vpro_enterprise", "amd_pro", "qualcomm_business", "apple_mdm", "basic"],
  },
  zeroTouch: { label: "Zero-touch deployment", kind: "boolean" },
  biosRemoteMgmt: { label: "Remote firmware management", kind: "boolean" },
  mdmSupported: { label: "MDM support", kind: "boolean" },
  warrantyStdYears: { label: "Standard warranty", kind: "number", unit: "years" },
  warrantyMaxYears: { label: "Maximum warranty", kind: "number", unit: "years" },
  milStd810h: { label: "MIL-STD-810H tested", kind: "boolean" },
  epeat: { label: "EPEAT rating", kind: "enum", values: ["gold", "silver", "bronze", "none"] },
};

/** Which normaliser kinds make sense for each kind of field. */
export const NORMALIZERS_FOR: Record<FieldKind, Normalizer["kind"][]> = {
  number: ["linear", "log", "inverse_linear", "step"],
  boolean: ["boolean"],
  enum: ["enum_map", "present"],
  text: ["enum_map", "present"],
};

/** The spec fields whose value differs between two snapshots, in SPEC_FIELDS order. Nulls compare equal. */
export function scoredFieldsChanged(a: SpecSnapshot, b: SpecSnapshot): (keyof SpecSnapshot)[] {
  return (Object.keys(SPEC_FIELDS) as (keyof SpecSnapshot)[]).filter((k) => a[k] !== b[k]);
}
