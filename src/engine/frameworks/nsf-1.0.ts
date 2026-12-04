import type { DeviceCategory, FrameworkDefinition } from "../types";

/**
 * Name Standard Framework v1.0 — SAMPLE criteria.
 * Placeholder thresholds that demonstrate the mechanism; the real standard replaces this
 * file with a new version (e.g. nsf-1.1.ts) without touching engine or UI code.
 */

const MOBILE: DeviceCategory[] = ["ai_laptop", "ai_2in1", "ai_workstation"];
const EVIDENCE_ALL = ["spec_sheet", "security_attestation", "npu_benchmark"] as const;

export const NSF_1_0: FrameworkDefinition = {
  code: "NSF",
  version: "1.0",
  name: "Name Standard Framework",
  sample: true,
  missingPolicy: "zero_and_flag",
  certificateValidityMonths: 24,
  dimensions: [
    {
      key: "hardware",
      label: "Hardware performance",
      weight: 30,
      criteria: [
        { key: "cpu_cores", label: "CPU cores", field: "cpuCores", weight: 25, normalizer: { kind: "linear", min: 4, max: 16 }, unit: "cores" },
        { key: "cpu_clock", label: "Peak CPU clock", field: "cpuMaxGhz", weight: 15, normalizer: { kind: "linear", min: 3.0, max: 5.5 }, unit: "GHz" },
        { key: "memory", label: "Memory capacity", field: "ramGb", weight: 25, normalizer: { kind: "log", min: 8, max: 128 }, unit: "GB" },
        {
          key: "memory_type",
          label: "Memory technology",
          field: "ramType",
          weight: 10,
          normalizer: { kind: "enum_map", map: { lpddr5x: 100, unified: 100, ddr5: 85, lpddr5: 80, ddr4: 50 } },
        },
        { key: "storage", label: "Storage capacity", field: "storageGb", weight: 10, normalizer: { kind: "log", min: 256, max: 4096 }, unit: "GB" },
        {
          key: "graphics",
          label: "Graphics class",
          field: "gpuClass",
          weight: 15,
          normalizer: { kind: "enum_map", map: { workstation: 100, discrete: 85, integrated_high: 65, integrated: 45 } },
        },
      ],
    },
    {
      key: "ai",
      label: "AI capability",
      weight: 30,
      criteria: [
        { key: "npu", label: "NPU throughput", field: "npuTops", weight: 40, normalizer: { kind: "log", min: 10, max: 80 }, unit: "TOPS" },
        { key: "platform_tops", label: "Platform AI throughput", field: "platformTops", weight: 20, normalizer: { kind: "log", min: 20, max: 1000 }, unit: "TOPS" },
        {
          key: "ai_platform",
          label: "On-device AI platform",
          field: "aiPlatform",
          weight: 15,
          normalizer: { kind: "enum_map", map: { copilot_plus: 100, apple_intelligence: 90, none: 30 } },
        },
        {
          key: "local_model_memory",
          label: "Memory for local models",
          field: "ramGb",
          weight: 25,
          normalizer: { kind: "step", steps: [{ gte: 64, score: 100 }, { gte: 32, score: 80 }, { gte: 16, score: 50 }, { gte: 0, score: 20 }] },
          unit: "GB",
        },
      ],
    },
    {
      key: "security",
      label: "Security",
      weight: 20,
      criteria: [
        {
          key: "root_of_trust",
          label: "Hardware root of trust",
          field: "rootOfTrust",
          weight: 30,
          normalizer: { kind: "enum_map", map: { pluton: 100, secure_enclave: 100, dtpm2: 90, ftpm2: 75, none: 0 } },
        },
        { key: "secure_boot", label: "Secure boot", field: "secureBoot", weight: 15, normalizer: { kind: "boolean" } },
        { key: "secured_core", label: "Secured-core PC", field: "securedCore", weight: 10, normalizer: { kind: "boolean" } },
        { key: "fingerprint", label: "Fingerprint reader", field: "fingerprint", weight: 10, normalizer: { kind: "boolean" } },
        { key: "ir_camera", label: "IR face sign-in", field: "irCamera", weight: 10, normalizer: { kind: "boolean" } },
        { key: "drive_encryption", label: "Hardware drive encryption", field: "selfEncryptingDrive", weight: 10, normalizer: { kind: "boolean" } },
        { key: "security_suite", label: "Vendor security suite", field: "securitySuite", weight: 15, normalizer: { kind: "present" } },
      ],
    },
    {
      key: "manageability",
      label: "Manageability",
      weight: 10,
      criteria: [
        {
          key: "remote_mgmt",
          label: "Remote management platform",
          field: "remoteMgmt",
          weight: 40,
          normalizer: { kind: "enum_map", map: { intel_vpro_enterprise: 100, amd_pro: 90, qualcomm_business: 75, apple_mdm: 75, basic: 40 } },
        },
        { key: "zero_touch", label: "Zero-touch deployment", field: "zeroTouch", weight: 20, normalizer: { kind: "boolean" } },
        { key: "bios_remote", label: "Remote firmware management", field: "biosRemoteMgmt", weight: 20, normalizer: { kind: "boolean" } },
        { key: "mdm", label: "MDM support", field: "mdmSupported", weight: 20, normalizer: { kind: "boolean" } },
      ],
    },
    {
      key: "usability",
      label: "Business usability",
      weight: 10,
      criteria: [
        { key: "warranty_std", label: "Standard warranty", field: "warrantyStdYears", weight: 20, normalizer: { kind: "linear", min: 1, max: 3 }, unit: "years" },
        { key: "warranty_max", label: "Maximum warranty", field: "warrantyMaxYears", weight: 10, normalizer: { kind: "linear", min: 3, max: 5 }, unit: "years" },
        { key: "battery", label: "Battery life (claimed)", field: "batteryLifeHours", weight: 20, normalizer: { kind: "linear", min: 8, max: 24 }, appliesTo: MOBILE, unit: "h" },
        { key: "weight", label: "Weight", field: "weightKg", weight: 20, normalizer: { kind: "inverse_linear", min: 1.0, max: 2.2 }, appliesTo: MOBILE, unit: "kg" },
        { key: "durability", label: "MIL-STD-810H tested", field: "milStd810h", weight: 15, normalizer: { kind: "boolean" } },
        {
          key: "sustainability",
          label: "EPEAT rating",
          field: "epeat",
          weight: 15,
          normalizer: { kind: "enum_map", map: { gold: 100, silver: 70, bronze: 40, none: 0 } },
        },
      ],
    },
  ],
  grades: [
    {
      key: "platinum",
      label: "Platinum",
      minScore: 90,
      certifiable: true,
      gates: [
        { kind: "evidence", types: [...EVIDENCE_ALL], minLevel: "lab", label: "All evidence verified by an independent lab" },
        { kind: "spec_min", field: "npuTops", min: 40, unit: "TOPS", label: "NPU ≥ 40 TOPS" },
        { kind: "dimension_min", dimension: "security", min: 85, label: "Security ≥ 85" },
        { kind: "spec_in", field: "rootOfTrust", values: ["pluton", "dtpm2", "secure_enclave"], label: "Hardware-isolated root of trust" },
        { kind: "spec_true", field: "secureBoot", label: "Secure boot" },
        { kind: "spec_min", field: "warrantyStdYears", min: 3, unit: "years", label: "Standard warranty ≥ 3 years" },
      ],
    },
    {
      key: "gold",
      label: "Gold",
      minScore: 80,
      certifiable: true,
      gates: [
        { kind: "evidence", types: [...EVIDENCE_ALL], minLevel: "manufacturer", label: "Evidence verified by manufacturer or lab" },
        { kind: "spec_min", field: "npuTops", min: 40, unit: "TOPS", label: "NPU ≥ 40 TOPS" },
        { kind: "dimension_min", dimension: "security", min: 75, label: "Security ≥ 75" },
        { kind: "spec_in", field: "rootOfTrust", values: ["pluton", "dtpm2", "ftpm2", "secure_enclave"], label: "TPM 2.0 or equivalent" },
        { kind: "spec_true", field: "secureBoot", label: "Secure boot" },
      ],
    },
    {
      key: "silver",
      label: "Silver",
      minScore: 70,
      certifiable: true,
      gates: [
        { kind: "evidence", types: ["spec_sheet", "security_attestation"], minLevel: "submitted", label: "Core evidence submitted" },
        { kind: "spec_min", field: "npuTops", min: 16, unit: "TOPS", label: "NPU ≥ 16 TOPS" },
        { kind: "dimension_min", dimension: "security", min: 65, label: "Security ≥ 65" },
      ],
    },
    {
      key: "standard",
      label: "Standard",
      minScore: 60,
      certifiable: true,
      gates: [{ kind: "evidence", types: ["spec_sheet"], minLevel: "submitted", label: "Spec sheet on file" }],
    },
    { key: "basic", label: "Basic", minScore: 0, certifiable: false, gates: [] },
  ],
};

export { frameworkChecksum } from "./checksum";
