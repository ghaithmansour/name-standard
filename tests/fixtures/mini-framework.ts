import type { FrameworkDefinition } from "@/engine/types";

/** A tiny framework whose arithmetic is easy to check by hand. */
export const MINI: FrameworkDefinition = {
  code: "MINI",
  version: "0.1",
  name: "Mini test framework",
  sample: true,
  missingPolicy: "zero_and_flag",
  certificateValidityMonths: 12,
  dimensions: [
    {
      key: "hardware",
      label: "A",
      weight: 60,
      criteria: [{ key: "c1", label: "NPU", field: "npuTops", weight: 1, normalizer: { kind: "linear", min: 0, max: 100 } }],
    },
    {
      key: "security",
      label: "B",
      weight: 40,
      criteria: [
        { key: "c2", label: "Secure boot", field: "secureBoot", weight: 1, normalizer: { kind: "boolean" } },
        { key: "c3", label: "Root of trust", field: "rootOfTrust", weight: 1, normalizer: { kind: "enum_map", map: { pluton: 100, none: 0 } } },
        { key: "c4", label: "Battery", field: "batteryLifeHours", weight: 1, normalizer: { kind: "linear", min: 0, max: 10 }, appliesTo: ["ai_laptop"] },
      ],
    },
  ],
  grades: [
    { key: "gold", label: "Gold", minScore: 40, certifiable: true, gates: [{ kind: "evidence", types: ["spec_sheet"], minLevel: "manufacturer", label: "Spec sheet verified" }] },
    { key: "silver", label: "Silver", minScore: 30, certifiable: true, gates: [] },
    { key: "basic", label: "Basic", minScore: 0, certifiable: false, gates: [] },
  ],
};
