import { TCO_2026, type TcoAssumptions } from "./assumptions/tco-2026";
import { meetsRequirements, type DecisionCandidate, type Requirements } from "./decision";
import { roundHalfUp } from "./round";
import type { GradeKey } from "./types";

export interface ProcurementInput {
  quantity: number;
  budgetUsd: number;
  horizonYears: number;
  minGrade?: GradeKey;
  requirements: Requirements;
  extendedWarranty: boolean;
  assumptions?: Partial<TcoAssumptions>;
}

export interface ProcurementLine {
  slug: string;
  name: string;
  grade: GradeKey;
  score: number;
  /** Certifiable grade (Standard or above); only these can be the recommended best value. */
  certifiable: boolean;
  unitPriceUsd: number;
  acquisitionUsd: number;
  warrantyUsd: number;
  managementUsd: number;
  energyUsd: number;
  tcoUsd: number;
  tcoPerDeviceYearUsd: number;
  withinBudget: boolean;
  budgetDeltaUsd: number;
  affordableUnits: number;
  valueIndex: number;
}

export interface ProcurementResult {
  lines: ProcurementLine[];
  excluded: { slug: string; reasons: string[] }[];
  assumptions: TcoAssumptions;
  bestValueSlug: string | null;
  withinBudgetCount: number;
}

export function analyzeProcurement(input: ProcurementInput, candidates: DecisionCandidate[]): ProcurementResult {
  const { quantity: qty, horizonYears: years, budgetUsd: budget } = input;
  if (!Number.isInteger(qty) || qty < 1) throw new RangeError("Quantity must be a whole number of at least 1.");
  if (!Number.isInteger(years) || years < 1 || years > 6) throw new RangeError("Horizon must be 1 to 6 years.");
  if (!(budget >= 0)) throw new RangeError("Budget cannot be negative.");

  const a: TcoAssumptions = { ...TCO_2026, ...input.assumptions };
  const excluded: ProcurementResult["excluded"] = [];
  const raw: Omit<ProcurementLine, "valueIndex">[] = [];

  for (const c of candidates) {
    const reasons = meetsRequirements(c, { requirements: input.requirements, minGrade: input.minGrade });
    if (reasons.length) {
      excluded.push({ slug: c.slug, reasons });
      continue;
    }
    const s = c.spec;
    const unit = c.priceUsd;
    const coveredYears = Math.min(years, s.warrantyMaxYears ?? years);
    const extraYears = Math.max(0, coveredYears - (s.warrantyStdYears ?? 1));
    const warrantyPerUnit = input.extendedWarranty ? unit * (a.extendedWarrantyPctPerYear / 100) * extraYears : 0;

    const acquisitionUsd = unit * qty;
    const warrantyUsd = Math.round(warrantyPerUnit * qty);
    const managementUsd = a.mgmtCostPerDeviceYearUsd[s.remoteMgmt ?? "basic"] * years * qty;
    const energyUsd = Math.round(((a.avgPowerWatts[s.category] * a.usageHoursPerYear) / 1000) * a.energyPriceUsdPerKwh * years * qty);
    const tcoUsd = acquisitionUsd + warrantyUsd + managementUsd + energyUsd;
    const capex = acquisitionUsd + warrantyUsd;

    raw.push({
      slug: c.slug,
      name: c.name,
      grade: c.evaluation.awardedGrade,
      score: c.evaluation.total,
      certifiable: c.evaluation.certifiable,
      unitPriceUsd: unit,
      acquisitionUsd,
      warrantyUsd,
      managementUsd,
      energyUsd,
      tcoUsd,
      tcoPerDeviceYearUsd: Math.round(tcoUsd / qty / years),
      withinBudget: capex <= budget,
      budgetDeltaUsd: budget - capex,
      affordableUnits: Math.floor(budget / (unit + warrantyPerUnit)),
    });
  }

  const ratio = (l: (typeof raw)[number]) => (l.tcoPerDeviceYearUsd > 0 ? l.score / l.tcoPerDeviceYearUsd : 0);
  const maxRatio = Math.max(0, ...raw.map(ratio));
  const lines: ProcurementLine[] = raw
    .map((l) => ({ ...l, valueIndex: maxRatio > 0 ? roundHalfUp((100 * ratio(l)) / maxRatio, 1) : 0 }))
    .sort((x, y) => y.valueIndex - x.valueIndex || x.unitPriceUsd - y.unitPriceUsd || x.slug.localeCompare(y.slug));

  return {
    lines,
    excluded,
    assumptions: a,
    bestValueSlug: lines.find((l) => l.withinBudget && l.certifiable)?.slug ?? null,
    withinBudgetCount: lines.filter((l) => l.withinBudget).length,
  };
}
