import { CATEGORY_LABEL, DIMENSION_LABEL, formatUsd, GRADE_LABEL } from "./labels";
import { roundHalfUp } from "./round";
import { DIMENSION_ORDER, GRADE_ORDER, type DeviceCategory, type DimensionKey, type EvaluationResult, type GradeKey, type SpecSnapshot } from "./types";

/**
 * Decision engine — SAMPLE rules, clearly labelled. Transparent and deterministic:
 * hard requirements filter, an organisation-type weight profile adjusted by workloads,
 * then fit (weighted dimension scores) blended with value for money.
 */

export type OrgType = "government" | "enterprise" | "education" | "healthcare";
export type Workload = "productivity_ai" | "local_llm" | "data_science" | "creative" | "field_mobile" | "secure_operations";

export interface Requirements {
  os?: ("windows" | "macos")[];
  /** Allowed form factors. */
  categories?: DeviceCategory[];
  copilotPlus?: boolean;
  minRamGb?: number;
  maxWeightKg?: number;
  minNpuTops?: number;
}

export interface DecisionProfile {
  orgType: OrgType;
  fleetSize: number;
  workloads: Workload[];
  requirements: Requirements;
  maxUnitPriceUsd?: number;
  minGrade?: GradeKey;
}

export interface DecisionCandidate {
  slug: string;
  name: string;
  os: "windows" | "macos";
  priceUsd: number;
  spec: SpecSnapshot;
  evaluation: EvaluationResult;
}

export interface Recommendation {
  slug: string;
  rank: number;
  fit: number;
  value: number;
  final: number;
  reasons: string[];
  tradeoffs: string[];
}

export interface DecisionResult {
  weights: Record<DimensionKey, number>;
  ranked: Recommendation[];
  excluded: { slug: string; reasons: string[] }[];
  rulesApplied: string[];
  sample: true;
}

export interface DecisionConfig {
  baseWeights: Record<OrgType, Record<DimensionKey, number>>;
  workloadBoosts: Record<Workload, Partial<Record<DimensionKey, number>>>;
  fitShare: number;
  valueShare: number;
}

export const DEFAULT_DECISION_CONFIG: DecisionConfig = {
  baseWeights: {
    government: { hardware: 15, ai: 20, security: 35, manageability: 20, usability: 10 },
    enterprise: { hardware: 25, ai: 30, security: 20, manageability: 15, usability: 10 },
    education: { hardware: 20, ai: 20, security: 15, manageability: 15, usability: 30 },
    healthcare: { hardware: 15, ai: 20, security: 35, manageability: 15, usability: 15 },
  },
  workloadBoosts: {
    productivity_ai: { ai: 5 },
    local_llm: { ai: 15, hardware: 5 },
    data_science: { hardware: 10, ai: 5 },
    creative: { hardware: 10 },
    field_mobile: { usability: 10 },
    secure_operations: { security: 10, manageability: 5 },
  },
  fitShare: 0.8,
  valueShare: 0.2,
};

export const ORG_LABEL: Record<OrgType, string> = {
  government: "Government",
  enterprise: "Enterprise",
  education: "Education",
  healthcare: "Healthcare",
};

export const WORKLOAD_LABEL: Record<Workload, string> = {
  productivity_ai: "AI-assisted productivity",
  local_llm: "Local language models",
  data_science: "Data science",
  creative: "Creative and media",
  field_mobile: "Field and mobile work",
  secure_operations: "Secure operations",
};

const OS_LABEL = { windows: "Windows", macos: "macOS" } as const;
const gradeRank = (g: GradeKey) => GRADE_ORDER.length - GRADE_ORDER.indexOf(g);

export function meetsRequirements(
  c: DecisionCandidate,
  p: Pick<DecisionProfile, "requirements" | "maxUnitPriceUsd" | "minGrade">,
): string[] {
  const r = p.requirements;
  const s = c.spec;
  const reasons: string[] = [];
  if (r.os && !r.os.includes(c.os)) reasons.push(`${OS_LABEL[c.os]} is not allowed by the requirements`);
  if (r.categories && !r.categories.includes(s.category)) reasons.push(`${CATEGORY_LABEL[s.category]} is not an allowed form factor`);
  if (r.copilotPlus && s.aiPlatform !== "copilot_plus") reasons.push("Not a Copilot+ PC");
  if (r.minRamGb !== undefined && (s.ramGb === null || s.ramGb < r.minRamGb))
    reasons.push(`Memory ${s.ramGb ?? "unknown"} GB is below the required ${r.minRamGb} GB`);
  if (r.minNpuTops !== undefined && (s.npuTops === null || s.npuTops < r.minNpuTops))
    reasons.push(`NPU ${s.npuTops ?? "none"} TOPS is below the required ${r.minNpuTops} TOPS`);
  if (r.maxWeightKg !== undefined) {
    if (s.weightKg === null) reasons.push("Weight not stated, so the weight limit cannot be checked");
    else if (s.weightKg > r.maxWeightKg) reasons.push(`Weight ${s.weightKg} kg exceeds the ${r.maxWeightKg} kg limit`);
  }
  if (p.maxUnitPriceUsd !== undefined && c.priceUsd > p.maxUnitPriceUsd)
    reasons.push(`Price ${formatUsd(c.priceUsd)} exceeds the ${formatUsd(p.maxUnitPriceUsd)} unit budget`);
  if (p.minGrade && gradeRank(c.evaluation.awardedGrade) < gradeRank(p.minGrade))
    reasons.push(`Grade ${GRADE_LABEL[c.evaluation.awardedGrade]} is below the required ${GRADE_LABEL[p.minGrade]}`);
  return reasons;
}

/** Base weights for the organisation plus workload boosts, rescaled to whole percents summing to 100. */
export function profileWeights(p: DecisionProfile, cfg: DecisionConfig = DEFAULT_DECISION_CONFIG): Record<DimensionKey, number> {
  const raw = { ...cfg.baseWeights[p.orgType] };
  for (const w of p.workloads) for (const [k, v] of Object.entries(cfg.workloadBoosts[w])) raw[k as DimensionKey] += v ?? 0;
  const total = DIMENSION_ORDER.reduce((a, k) => a + raw[k], 0);
  const exact = DIMENSION_ORDER.map((k) => ({ k, x: (raw[k] * 100) / total }));
  const out = Object.fromEntries(exact.map(({ k, x }) => [k, Math.floor(x)])) as Record<DimensionKey, number>;
  let remaining = 100 - DIMENSION_ORDER.reduce((a, k) => a + out[k], 0);
  const byRemainder = [...exact].sort((a, b) => b.x - Math.floor(b.x) - (a.x - Math.floor(a.x)));
  for (const { k } of byRemainder) {
    if (remaining <= 0) break;
    out[k] += 1;
    remaining -= 1;
  }
  return out;
}

const dimScore = (c: DecisionCandidate, k: DimensionKey) => c.evaluation.dimensions.find((d) => d.key === k)?.score ?? 0;

export function recommend(p: DecisionProfile, candidates: DecisionCandidate[], cfg: DecisionConfig = DEFAULT_DECISION_CONFIG): DecisionResult {
  const weights = profileWeights(p, cfg);
  const excluded: DecisionResult["excluded"] = [];
  const eligible: DecisionCandidate[] = [];
  for (const c of candidates) {
    const reasons = meetsRequirements(c, p);
    if (reasons.length) excluded.push({ slug: c.slug, reasons });
    else eligible.push(c);
  }

  const fits = eligible.map((c) => roundHalfUp(DIMENSION_ORDER.reduce((a, k) => a + weights[k] * dimScore(c, k), 0) / 100, 1));
  const valueRaw = eligible.map((c, i) => (c.priceUsd > 0 ? fits[i] / c.priceUsd : 0));
  const maxValue = Math.max(0, ...valueRaw);
  const averages = Object.fromEntries(
    DIMENSION_ORDER.map((k) => [k, eligible.length ? eligible.reduce((a, c) => a + dimScore(c, k), 0) / eligible.length : 0]),
  ) as Record<DimensionKey, number>;

  const scored = eligible.map((c, i) => {
    const value = maxValue > 0 ? roundHalfUp((100 * valueRaw[i]) / maxValue, 1) : 0;
    const final = roundHalfUp(cfg.fitShare * fits[i] + cfg.valueShare * value, 1);
    const diffs = DIMENSION_ORDER.map((k) => ({ k, score: dimScore(c, k), diff: dimScore(c, k) - averages[k] }));
    const reasons = [...diffs]
      .filter((d) => d.diff > 0.05)
      .sort((a, b) => b.diff - a.diff)
      .slice(0, 2)
      .map((d) => `${DIMENSION_LABEL[d.k]} ${d.score.toFixed(1)}, ${d.diff.toFixed(1)} above the shortlist average`);
    if (eligible.length === 1) reasons.push("The only device that meets every requirement");
    if (p.maxUnitPriceUsd !== undefined) reasons.push(`${formatUsd(p.maxUnitPriceUsd - c.priceUsd)} under the unit budget`);
    const tradeoffs = diffs
      .filter((d) => d.diff <= -5)
      .map((d) => `${DIMENSION_LABEL[d.k]} ${d.score.toFixed(1)}, ${Math.abs(d.diff).toFixed(1)} below the shortlist average`);
    const gaps = c.evaluation.dataGaps.length;
    if (gaps) tradeoffs.push(`${gaps} spec value${gaps === 1 ? "" : "s"} not stated by the manufacturer`);
    return { c, fit: fits[i], value, final, reasons, tradeoffs };
  });

  scored.sort((a, b) => b.final - a.final || a.c.priceUsd - b.c.priceUsd || a.c.slug.localeCompare(b.c.slug));

  const boosts = p.workloads.map((w) => {
    const parts = Object.entries(cfg.workloadBoosts[w]).map(([k, v]) => `${DIMENSION_LABEL[k as DimensionKey]} +${v}`);
    return `${WORKLOAD_LABEL[w]} workload: ${parts.join(", ")}`;
  });
  const rulesApplied = [
    `${ORG_LABEL[p.orgType]} weight profile: ${DIMENSION_ORDER.map((k) => `${DIMENSION_LABEL[k]} ${cfg.baseWeights[p.orgType][k]}%`).join(", ")}`,
    ...boosts,
    `Final weights: ${DIMENSION_ORDER.map((k) => `${DIMENSION_LABEL[k]} ${weights[k]}%`).join(", ")}`,
    `Hard requirements excluded ${excluded.length} of ${candidates.length} devices`,
    `Rank = ${Math.round(cfg.fitShare * 100)}% fit + ${Math.round(cfg.valueShare * 100)}% value for money`,
  ];

  return {
    weights,
    ranked: scored.map((s, i) => ({ slug: s.c.slug, rank: i + 1, fit: s.fit, value: s.value, final: s.final, reasons: s.reasons, tradeoffs: s.tradeoffs })),
    excluded,
    rulesApplied,
    sample: true,
  };
}
