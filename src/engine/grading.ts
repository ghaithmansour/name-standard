import { valueLabel } from "./labels";
import { roundHalfUp } from "./round";
import type {
  DimensionKey,
  EvidenceLevel,
  EvidenceLevels,
  GateDef,
  GateResult,
  GradeCheck,
  GradeDef,
  GradeOutcome,
  SpecSnapshot,
} from "./types";

export interface GradeContext {
  spec: SpecSnapshot;
  evidence: EvidenceLevels;
  dimensionScores: Record<DimensionKey, number>;
}

const LEVEL_RANK: Record<EvidenceLevel, number> = { none: 0, submitted: 1, manufacturer: 2, lab: 3 };
const LEVEL_VERB: Record<Exclude<EvidenceLevel, "none">, string> = {
  submitted: "submitted",
  manufacturer: "verified",
  lab: "lab-verified",
};
const LEVEL_REQUIRED: Record<Exclude<EvidenceLevel, "none">, string> = {
  submitted: "submitted",
  manufacturer: "manufacturer or lab",
  lab: "independent lab",
};

export function evidenceLevelRank(level: EvidenceLevel): number {
  return LEVEL_RANK[level];
}

const withUnit = (v: unknown, unit?: string) => (unit ? `${v} ${unit === "years" && v === 1 ? "year" : unit}` : String(v));

export function checkGate(gate: GateDef, ctx: GradeContext): GateResult {
  const base = { label: gate.label, kind: gate.kind };
  switch (gate.kind) {
    case "dimension_min": {
      const score = ctx.dimensionScores[gate.dimension];
      return { ...base, passed: score >= gate.min, actual: score.toFixed(1), required: `≥ ${gate.min}` };
    }
    case "spec_min": {
      const v = ctx.spec[gate.field];
      const passed = typeof v === "number" && v >= gate.min;
      return {
        ...base,
        passed,
        actual: typeof v === "number" ? withUnit(v, gate.unit) : "not stated",
        required: `≥ ${withUnit(gate.min, gate.unit)}`,
      };
    }
    case "spec_true": {
      const v = ctx.spec[gate.field];
      return { ...base, passed: v === true, actual: valueLabel(v), required: "yes" };
    }
    case "spec_in": {
      const v = ctx.spec[gate.field];
      return {
        ...base,
        passed: v !== null && gate.values.includes(String(v)),
        actual: valueLabel(v),
        required: gate.values.map(valueLabel).join(" or "),
      };
    }
    case "evidence": {
      const need = LEVEL_RANK[gate.minLevel];
      const met = gate.types.filter((t) => LEVEL_RANK[ctx.evidence[t]] >= need).length;
      return {
        ...base,
        passed: met === gate.types.length,
        actual: `${met} of ${gate.types.length} ${LEVEL_VERB[gate.minLevel]}`,
        required: `all ${gate.types.length}, ${LEVEL_REQUIRED[gate.minLevel]}`,
      };
    }
  }
}

/**
 * Score and grade are distinct: the score band is the range the score falls in; the
 * awarded grade is the highest grade whose range is reached AND whose gates all pass.
 */
export function determineGrade(total: number, ctx: GradeContext, grades: GradeDef[]): GradeOutcome {
  const checks: GradeCheck[] = grades.map((g) => {
    const inRange = total >= g.minScore;
    const gates = g.gates.map((gate) => checkGate(gate, ctx));
    return { grade: g.key, inRange, gates, eligible: inRange && gates.every((r) => r.passed) };
  });

  const bandIndex = checks.findIndex((c) => c.inRange);
  const awardedIndex = checks.findIndex((c) => c.eligible);
  const scoreBand = grades[bandIndex === -1 ? grades.length - 1 : bandIndex].key;
  const awardedDef = grades[awardedIndex === -1 ? grades.length - 1 : awardedIndex];

  const heldBackBy = checks
    .slice(0, awardedIndex === -1 ? checks.length : awardedIndex)
    .filter((c) => c.inRange)
    .map((c) => ({ grade: c.grade, gates: c.gates.filter((r) => !r.passed) }));

  const nextIndex = (awardedIndex === -1 ? grades.length : awardedIndex) - 1;
  const nextGrade =
    nextIndex >= 0
      ? {
          grade: grades[nextIndex].key,
          pointsNeeded: Math.max(0, roundHalfUp(grades[nextIndex].minScore - total, 1)),
          failingGates: checks[nextIndex].gates.filter((r) => !r.passed),
        }
      : null;

  return { scoreBand, awardedGrade: awardedDef.key, certifiable: awardedDef.certifiable, checks, heldBackBy, nextGrade };
}
