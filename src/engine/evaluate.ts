import { canonicalJson, sha256Hex } from "./canonical";
import { frameworkChecksum } from "./frameworks/checksum";
import { determineGrade } from "./grading";
import { normalize } from "./normalize";
import { roundHalfUp } from "./round";
import type {
  CriterionResult,
  DimensionKey,
  DimensionResult,
  EvaluationResult,
  EvidenceLevels,
  FrameworkDefinition,
  SpecSnapshot,
} from "./types";

/**
 * Weighted total in integer arithmetic: scores in tenths × integer weight percent.
 * Contributions are exact to 2 dp; the total rounds half-up to 0.1.
 */
export function combineDimensions(dims: { score: number; weight: number }[]): { contributions: number[]; total: number } {
  const tenths = dims.map((d) => Math.round(d.score * 10));
  const contributions = dims.map((d, i) => (tenths[i] * d.weight) / 1000);
  const sum = dims.reduce((acc, d, i) => acc + tenths[i] * d.weight, 0);
  return { contributions, total: Math.round(sum / 100) / 10 };
}

export function scoreDimensions(spec: SpecSnapshot, f: FrameworkDefinition): { dimensions: Omit<DimensionResult, "contribution">[]; dataGaps: string[] } {
  const dataGaps: string[] = [];
  const dimensions = f.dimensions.map((dim) => {
    const criteria: CriterionResult[] = dim.criteria.map((c) => {
      const rawValue = spec[c.field];
      const base = { key: c.key, label: c.label, field: c.field, rawValue, weight: c.weight, ...(c.unit ? { unit: c.unit } : {}) };
      if (c.appliesTo && !c.appliesTo.includes(spec.category)) return { ...base, score: 0, status: "not_applicable" };
      const s = normalize(rawValue, c.normalizer);
      if (s === null) {
        dataGaps.push(c.key);
        return { ...base, score: 0, status: "missing" };
      }
      return { ...base, score: roundHalfUp(s, 1), status: "scored" };
    });
    const applicable = criteria.filter((c) => c.status !== "not_applicable");
    const weightSum = applicable.reduce((a, c) => a + c.weight, 0);
    const score = weightSum === 0 ? 0 : roundHalfUp(applicable.reduce((a, c) => a + c.score * c.weight, 0) / weightSum, 1);
    return { key: dim.key, label: dim.label, weight: dim.weight, score, criteria };
  });
  return { dimensions, dataGaps };
}

export function evaluateDevice(input: { spec: SpecSnapshot; evidence: EvidenceLevels }, f: FrameworkDefinition): EvaluationResult {
  const checksum = frameworkChecksum(f);
  const { dimensions: scored, dataGaps } = scoreDimensions(input.spec, f);
  const { contributions, total } = combineDimensions(scored);
  const dimensions: DimensionResult[] = scored.map((d, i) => ({ ...d, contribution: contributions[i] }));
  const dimensionScores = Object.fromEntries(dimensions.map((d) => [d.key, d.score])) as Record<DimensionKey, number>;
  const outcome = determineGrade(total, { spec: input.spec, evidence: input.evidence, dimensionScores }, f.grades);

  return {
    frameworkCode: f.code,
    frameworkVersion: f.version,
    frameworkChecksum: checksum,
    total,
    dimensions,
    dataGaps,
    inputHash: sha256Hex(canonicalJson({ spec: input.spec, evidence: input.evidence, framework: checksum })),
    ...outcome,
  };
}
