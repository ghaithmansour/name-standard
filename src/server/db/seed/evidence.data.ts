/**
 * Evidence states for the demo. The spec sheet is the manufacturer's public document (real
 * URL); security attestations and NPU benchmarks are DEMO evidence, labelled as such.
 * States are chosen so the seeded catalogue shows every part of the grading mechanism:
 * a Platinum device with lab-verified evidence, a device whose score is in the Gold range but
 * whose benchmark is pending (awarded Silver), submitted/pending/rejected items, and Basic devices.
 */
type Status = "submitted" | "pending" | "verified" | "rejected";
type Verifier = "manufacturer" | "lab" | "name_standard" | null;
export interface EvidenceState {
  status: Status;
  verifiedBy: Verifier;
}
export interface DeviceEvidencePlan {
  spec_sheet: EvidenceState;
  security_attestation: EvidenceState;
  npu_benchmark: EvidenceState;
}

const verified = (verifiedBy: Exclude<Verifier, null>): EvidenceState => ({ status: "verified", verifiedBy });
const state = (status: Exclude<Status, "verified">): EvidenceState => ({ status, verifiedBy: null });

export const DEFAULT_EVIDENCE: DeviceEvidencePlan = {
  spec_sheet: verified("manufacturer"),
  security_attestation: verified("lab"),
  npu_benchmark: verified("manufacturer"),
};

export const EVIDENCE_OVERRIDES: Record<string, Partial<DeviceEvidencePlan>> = {
  // Platinum: everything independently verified.
  "hp-zbook-ultra-g1a-14": { spec_sheet: verified("name_standard"), security_attestation: verified("lab"), npu_benchmark: verified("lab") },
  // The demo story: score 84.2 is in the Gold range, but the benchmark is still pending → Silver.
  "hp-elitebook-x-g1a-14": { npu_benchmark: state("pending") },
  "lenovo-thinkpad-t14s-gen6-snapdragon": { npu_benchmark: state("submitted") },
  "dell-latitude-7455": { security_attestation: state("pending") },
  "acer-travelmate-p6-14-ai": { npu_benchmark: state("rejected") },
  "samsung-galaxy-book5-pro-14": { security_attestation: state("submitted"), npu_benchmark: state("submitted") },
  "apple-mac-mini-m4": { security_attestation: state("submitted"), npu_benchmark: state("submitted") },
};

export function evidencePlanFor(slug: string): DeviceEvidencePlan {
  return { ...DEFAULT_EVIDENCE, ...EVIDENCE_OVERRIDES[slug] };
}
