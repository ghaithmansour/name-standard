import { EVIDENCE_LEVEL_LABEL, EVIDENCE_TYPE_LABEL, valueLabel } from "@/engine/labels";
import type { FrameworkDefinition, GateDef, Normalizer } from "@/engine/types";

/**
 * Plain-language descriptions of framework rules, read from the definition data.
 * Mirrors the mapping table in the generated methodology document, worded for readers.
 */

export interface Mapping {
  /** One-sentence description of how a raw value becomes a 0–100 score. */
  text?: string;
  /** Value → score pairs, for mappings that are a lookup rather than a curve. */
  scale?: { label: string; score: number }[];
}

const trim = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, ""));
const withUnit = (n: number, unit?: string) => `${trim(n)}${unit ? ` ${unit}` : ""}`;

export function describeNormalizer(n: Normalizer, unit?: string): Mapping {
  switch (n.kind) {
    case "linear":
      return { text: `${withUnit(n.min, unit)} scores 0 and ${withUnit(n.max, unit)} scores 100, in even steps between.` };
    case "inverse_linear":
      return { text: `Lower is better: ${withUnit(n.min, unit)} scores 100 and ${withUnit(n.max, unit)} scores 0, in even steps between.` };
    case "log":
      return { text: `${withUnit(n.min, unit)} scores 0 and ${withUnit(n.max, unit)} scores 100; each doubling adds the same number of points.` };
    case "boolean":
      return { text: "Yes scores 100, no scores 0." };
    case "present":
      return { text: "Any named value scores 100; none scores 0." };
    case "enum_map":
      return {
        scale: Object.entries(n.map)
          .sort((a, b) => b[1] - a[1])
          .map(([k, score]) => ({ label: valueLabel(k), score })),
      };
    case "step": {
      const steps = [...n.steps].sort((a, b) => b.gte - a.gte);
      return {
        scale: steps.map((s, i) => ({
          label: s.gte <= 0 && i > 0 ? `under ${withUnit(steps[i - 1].gte, unit)}` : `${withUnit(s.gte, unit)} or more`,
          score: s.score,
        })),
      };
    }
  }
}

/** Extra detail for a gate whose label alone does not say what is accepted. */
export function gateDetail(g: GateDef): string | null {
  switch (g.kind) {
    case "evidence":
      return `${g.types.map((t) => EVIDENCE_TYPE_LABEL[t]).join(", ")}: each at least ${EVIDENCE_LEVEL_LABEL[g.minLevel]}.`;
    case "spec_in":
      return `Accepted: ${g.values.map(valueLabel).join(", ")}.`;
    default:
      return null;
  }
}

/** Score range of each grade, as printed in the grade table ("80–89.9", "90–100", "below 60"). */
export function gradeRange(f: FrameworkDefinition, index: number): string {
  const g = f.grades[index];
  if (g.minScore === 0) return `below ${f.grades[index - 1]?.minScore ?? 0}`;
  const upper = index === 0 ? "100" : trim(f.grades[index - 1].minScore - 0.1);
  return `${g.minScore}–${upper}`;
}

/** Maximum points a criterion can add to the total (dimension weight × its share of the dimension). */
export function criterionPoints(dimensionWeight: number, criterionWeight: number, dimensionCriteriaWeight: number): string {
  return trim((dimensionWeight * criterionWeight) / dimensionCriteriaWeight);
}

export const MISSING_POLICY_TEXT: Record<FrameworkDefinition["missingPolicy"], string> = {
  zero_and_flag: "A value the manufacturer does not state scores 0 and is flagged as a data gap.",
};
