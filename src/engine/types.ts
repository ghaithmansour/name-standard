/**
 * Domain types shared by every engine. Engines are pure: they take these values in
 * and return these values out, with no I/O. Rules (criteria, weights, gates) are data
 * described by FrameworkDefinition — never hard-coded in engines or UI.
 */

export type GradeKey = "platinum" | "gold" | "silver" | "standard" | "basic";
/** Highest first. */
export const GRADE_ORDER: GradeKey[] = ["platinum", "gold", "silver", "standard", "basic"];

export type DimensionKey = "hardware" | "ai" | "security" | "manageability" | "usability";
export const DIMENSION_ORDER: DimensionKey[] = ["hardware", "ai", "security", "manageability", "usability"];

export type DeviceCategory = "ai_laptop" | "ai_workstation" | "ai_desktop" | "ai_2in1";
export type RootOfTrust = "pluton" | "dtpm2" | "ftpm2" | "secure_enclave" | "none";
export type RemoteMgmtTier = "intel_vpro_enterprise" | "amd_pro" | "qualcomm_business" | "apple_mdm" | "basic";
export type AiPlatform = "copilot_plus" | "apple_intelligence" | "none";
export type GpuClass = "integrated" | "integrated_high" | "discrete" | "workstation";
export type EvidenceType = "spec_sheet" | "security_attestation" | "npu_benchmark";
export const EVIDENCE_TYPES: EvidenceType[] = ["spec_sheet", "security_attestation", "npu_benchmark"];
/** Ordered: none < submitted < manufacturer < lab. */
export type EvidenceLevel = "none" | "submitted" | "manufacturer" | "lab";

/** The spec values an evaluation reads. Null means "not known" (a data gap). */
export interface SpecSnapshot {
  category: DeviceCategory;
  architecture: "x86" | "arm";
  cpuCores: number | null;
  cpuMaxGhz: number | null;
  npuTops: number | null;
  platformTops: number | null;
  gpuClass: GpuClass | null;
  ramGb: number | null;
  ramType: string | null;
  storageGb: number | null;
  weightKg: number | null;
  batteryLifeHours: number | null;
  aiPlatform: AiPlatform | null;
  rootOfTrust: RootOfTrust | null;
  secureBoot: boolean | null;
  securedCore: boolean | null;
  fingerprint: boolean | null;
  irCamera: boolean | null;
  selfEncryptingDrive: boolean | null;
  securitySuite: string | null;
  remoteMgmt: RemoteMgmtTier | null;
  zeroTouch: boolean | null;
  biosRemoteMgmt: boolean | null;
  mdmSupported: boolean | null;
  warrantyStdYears: number | null;
  warrantyMaxYears: number | null;
  milStd810h: boolean | null;
  epeat: "gold" | "silver" | "bronze" | "none" | null;
}

export type EvidenceLevels = Record<EvidenceType, EvidenceLevel>;

export type Normalizer =
  | { kind: "linear"; min: number; max: number }
  | { kind: "log"; min: number; max: number }
  | { kind: "inverse_linear"; min: number; max: number }
  | { kind: "boolean" }
  | { kind: "present" }
  | { kind: "enum_map"; map: Record<string, number> }
  | { kind: "step"; steps: { gte: number; score: number }[] };

export interface CriterionDef {
  key: string;
  label: string;
  field: keyof SpecSnapshot;
  weight: number;
  normalizer: Normalizer;
  /** When set, the criterion only applies to these categories; elsewhere it is excluded and weights renormalise. */
  appliesTo?: DeviceCategory[];
  unit?: string;
}

export interface DimensionDef {
  key: DimensionKey;
  label: string;
  /** Integer percent; all dimensions sum to 100. */
  weight: number;
  criteria: CriterionDef[];
}

export type GateDef =
  | { kind: "dimension_min"; dimension: DimensionKey; min: number; label: string }
  | { kind: "spec_min"; field: keyof SpecSnapshot; min: number; label: string; unit?: string }
  | { kind: "spec_true"; field: keyof SpecSnapshot; label: string }
  | { kind: "spec_in"; field: keyof SpecSnapshot; values: string[]; label: string }
  | { kind: "evidence"; types: EvidenceType[]; minLevel: Exclude<EvidenceLevel, "none">; label: string };

export interface GradeDef {
  key: GradeKey;
  label: string;
  minScore: number;
  certifiable: boolean;
  gates: GateDef[];
}

export interface FrameworkDefinition {
  code: string;
  version: string;
  name: string;
  /** True while criteria are placeholders pending the real standard. */
  sample: boolean;
  missingPolicy: "zero_and_flag";
  certificateValidityMonths: number;
  dimensions: DimensionDef[];
  /** Highest grade first. */
  grades: GradeDef[];
}

export interface CriterionResult {
  key: string;
  label: string;
  field: keyof SpecSnapshot;
  rawValue: unknown;
  score: number;
  weight: number;
  unit?: string;
  status: "scored" | "missing" | "not_applicable";
}

export interface DimensionResult {
  key: DimensionKey;
  label: string;
  weight: number;
  score: number;
  contribution: number;
  criteria: CriterionResult[];
}

export interface GateResult {
  label: string;
  kind: GateDef["kind"];
  passed: boolean;
  actual: string;
  required: string;
}

export interface GradeCheck {
  grade: GradeKey;
  inRange: boolean;
  gates: GateResult[];
  eligible: boolean;
}

export interface GradeOutcome {
  /** The grade range the score alone falls in. */
  scoreBand: GradeKey;
  /** Highest grade whose range is reached and whose gates all pass. */
  awardedGrade: GradeKey;
  certifiable: boolean;
  checks: GradeCheck[];
  /** Every grade above the awarded one whose range was reached, with the gates that failed. */
  heldBackBy: { grade: GradeKey; gates: GateResult[] }[];
  /** The grade immediately above the awarded one (null at Platinum). */
  nextGrade: { grade: GradeKey; pointsNeeded: number; failingGates: GateResult[] } | null;
}

export interface EvaluationResult extends GradeOutcome {
  frameworkCode: string;
  frameworkVersion: string;
  frameworkChecksum: string;
  total: number;
  dimensions: DimensionResult[];
  dataGaps: string[];
  inputHash: string;
}
