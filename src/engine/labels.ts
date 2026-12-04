import type { DeviceCategory, DimensionKey, EvidenceLevel, EvidenceType, GradeKey, RemoteMgmtTier, RootOfTrust } from "./types";

/** Human-readable labels for enumerated values, shared by UI, API consumers and PDFs. */
export const GRADE_LABEL: Record<GradeKey, string> = {
  platinum: "Platinum",
  gold: "Gold",
  silver: "Silver",
  standard: "Standard",
  basic: "Basic",
};

export const ROOT_OF_TRUST_LABEL: Record<RootOfTrust, string> = {
  pluton: "Microsoft Pluton",
  dtpm2: "Discrete TPM 2.0",
  ftpm2: "Firmware TPM 2.0",
  secure_enclave: "Apple Secure Enclave",
  none: "None",
};

export const REMOTE_MGMT_LABEL: Record<RemoteMgmtTier, string> = {
  intel_vpro_enterprise: "Intel vPro Enterprise",
  amd_pro: "AMD PRO Manageability",
  qualcomm_business: "Snapdragon (in-band, via Intune)",
  apple_mdm: "Apple Business Manager + MDM",
  basic: "Basic (MDM only)",
};

export const CATEGORY_LABEL: Record<DeviceCategory, string> = {
  ai_laptop: "AI laptop",
  ai_workstation: "AI workstation",
  ai_desktop: "AI desktop",
  ai_2in1: "AI 2-in-1",
};

export const EVIDENCE_TYPE_LABEL: Record<EvidenceType, string> = {
  spec_sheet: "Manufacturer spec sheet",
  security_attestation: "Security attestation",
  npu_benchmark: "Independent NPU benchmark report",
};

export const EVIDENCE_LEVEL_LABEL: Record<EvidenceLevel, string> = {
  none: "missing",
  submitted: "submitted",
  manufacturer: "verified by manufacturer",
  lab: "verified by lab",
};

/** Labels for the remaining enumerated spec values (graphics class, AI platform, memory type, EPEAT). */
const ENUM_LABEL: Record<string, string> = {
  workstation: "Workstation GPU",
  discrete: "Discrete-class GPU",
  integrated_high: "High-end integrated GPU",
  integrated: "Integrated GPU",
  copilot_plus: "Copilot+ PC",
  apple_intelligence: "Apple Intelligence",
  lpddr5x: "LPDDR5X",
  lpddr5: "LPDDR5",
  ddr5: "DDR5",
  ddr4: "DDR4",
  unified: "Unified memory",
  gold: "EPEAT Gold",
  silver: "EPEAT Silver",
  bronze: "EPEAT Bronze",
};

/** Label for any enumerated spec value, falling back to the raw value. */
export function valueLabel(value: unknown): string {
  if (value === null || value === undefined) return "not stated";
  if (value === true) return "yes";
  if (value === false) return "no";
  const s = String(value);
  return (ROOT_OF_TRUST_LABEL as Record<string, string>)[s] ?? (REMOTE_MGMT_LABEL as Record<string, string>)[s] ?? ENUM_LABEL[s] ?? s;
}

export const DIMENSION_LABEL: Record<DimensionKey, string> = {
  hardware: "Hardware performance",
  ai: "AI capability",
  security: "Security",
  manageability: "Manageability",
  usability: "Business usability",
};

/** Whole-dollar USD with thousands separators: 2249 → "US$2,249". */
export function formatUsd(n: number): string {
  return `${n < 0 ? "−" : ""}US$${Math.abs(Math.round(n)).toLocaleString("en-US")}`;
}
