import { describe, expect, test } from "vitest";
import { TCO_2026 } from "@/engine/assumptions/tco-2026";
import type { DecisionCandidate } from "@/engine/decision";
import { evaluateDevice } from "@/engine/evaluate";
import { NSF_1_0 } from "@/engine/frameworks/nsf-1.0";
import { analyzeProcurement, type ProcurementInput } from "@/engine/procurement";
import type { SpecSnapshot } from "@/engine/types";
import { allVerified, baseSpec } from "../fixtures/specs";

const candidate = (slug: string, priceUsd: number, spec: Partial<SpecSnapshot> = {}): DecisionCandidate => {
  const s = baseSpec({ npuTops: 45, rootOfTrust: "pluton", secureBoot: true, warrantyStdYears: 3, warrantyMaxYears: 5, remoteMgmt: "qualcomm_business", ...spec });
  return { slug, name: slug, os: "windows", priceUsd, spec: s, evaluation: evaluateDevice({ spec: s, evidence: allVerified }, NSF_1_0) };
};

const RICH: Partial<SpecSnapshot> = { cpuCores: 12, ramGb: 32, platformTops: 80, aiPlatform: "copilot_plus", securedCore: true, fingerprint: true, irCamera: true, securitySuite: "Suite", zeroTouch: true, mdmSupported: true, biosRemoteMgmt: true };

const input = (o: Partial<ProcurementInput> = {}): ProcurementInput => ({
  quantity: 100, budgetUsd: 150000, horizonYears: 4, requirements: {}, extendedWarranty: true, ...o,
});

describe("analyzeProcurement", () => {
  test("computes a hand-checked TCO line", () => {
    const r = analyzeProcurement(input(), [candidate("a", 2000)]);
    expect(r.lines[0]).toMatchObject({
      unitPriceUsd: 2000,
      acquisitionUsd: 200000,
      warrantyUsd: 16000,
      managementUsd: 48000,
      energyUsd: 1224,
      tcoUsd: 265224,
      tcoPerDeviceYearUsd: 663,
      withinBudget: false,
      budgetDeltaUsd: -66000,
      affordableUnits: 69,
    });
    expect(r.bestValueSlug).toBeNull();
    expect(r.withinBudgetCount).toBe(0);
  });

  test("no extended warranty means no warranty cost", () => {
    expect(analyzeProcurement(input({ extendedWarranty: false }), [candidate("a", 2000)]).lines[0].warrantyUsd).toBe(0);
  });

  test("a budget smaller than one unit affords zero units", () => {
    const line = analyzeProcurement(input({ budgetUsd: 1000 }), [candidate("a", 2000)]).lines[0];
    expect(line.affordableUnits).toBe(0);
    expect(line.withinBudget).toBe(false);
  });

  test("rejects a quantity below 1 and a horizon outside 1–6 years", () => {
    expect(() => analyzeProcurement(input({ quantity: 0 }), [candidate("a", 2000)])).toThrow(RangeError);
    expect(() => analyzeProcurement(input({ horizonYears: 0 }), [candidate("a", 2000)])).toThrow(RangeError);
    expect(() => analyzeProcurement(input({ horizonYears: 7 }), [candidate("a", 2000)])).toThrow(RangeError);
  });

  test("assumption overrides are applied and reported", () => {
    const r = analyzeProcurement(input({ assumptions: { energyPriceUsdPerKwh: 0 } }), [candidate("a", 2000)]);
    expect(r.lines[0].energyUsd).toBe(0);
    expect(r.assumptions.energyPriceUsdPerKwh).toBe(0);
    expect(r.assumptions.version).toBe(TCO_2026.version);
  });

  test("orders lines by value and picks the best line within budget", () => {
    const r = analyzeProcurement(input({ budgetUsd: 400000 }), [candidate("dear", 3800, RICH), candidate("cheap", 1200, RICH), candidate("mid", 2000, RICH)]);
    expect(r.lines.map((l) => l.slug)).toEqual(["cheap", "mid", "dear"]);
    expect(r.lines[0].valueIndex).toBe(100);
    expect(r.bestValueSlug).toBe("cheap");
    expect(r.withinBudgetCount).toBe(2);
  });

  test("best value only considers certifiable devices (Standard or above)", () => {
    const basic = candidate("basic-cheap", 200, { cpuCores: 8, ramGb: 16, platformTops: 60, aiPlatform: "copilot_plus", fingerprint: true });
    const good = candidate("good", 1800, RICH);
    expect(basic.evaluation.awardedGrade).toBe("basic");
    expect(good.evaluation.certifiable).toBe(true);
    const r = analyzeProcurement(input({ budgetUsd: 400000 }), [basic, good]);
    expect(r.lines[0].slug).toBe("basic-cheap");
    expect(r.bestValueSlug).toBe("good");
  });

  test("excludes devices that fail requirements", () => {
    const r = analyzeProcurement(input({ requirements: { minRamGb: 32 } }), [candidate("small", 1000, { ramGb: 16 }), candidate("big", 1500, { ramGb: 32 })]);
    expect(r.lines.map((l) => l.slug)).toEqual(["big"]);
    expect(r.excluded).toEqual([{ slug: "small", reasons: ["Memory 16 GB is below the required 32 GB"] }]);
  });
});
