import { describe, expect, test } from "vitest";
import { NSF_1_0 } from "@/engine/frameworks/nsf-1.0";
import { checkGate, determineGrade, evidenceLevelRank } from "@/engine/grading";
import type { DimensionKey, EvidenceLevels, SpecSnapshot } from "@/engine/types";
import { allVerified, baseSpec } from "../fixtures/specs";

interface Ctx { spec: SpecSnapshot; evidence: EvidenceLevels; dimensionScores: Record<DimensionKey, number> }
const ctx = (o: Partial<Ctx> = {}): Ctx => ({
  spec: baseSpec({ npuTops: 45, rootOfTrust: "pluton", secureBoot: true, warrantyStdYears: 3 }),
  evidence: { spec_sheet: "manufacturer", security_attestation: "lab", npu_benchmark: "submitted" },
  dimensionScores: { hardware: 81, ai: 88.5, security: 86, manageability: 78, usability: 83.5 },
  ...o,
});

describe("determineGrade", () => {
  test("84.2 in the Gold range is awarded Silver while benchmark evidence is pending", () => {
    const g = determineGrade(84.2, ctx(), NSF_1_0.grades);
    expect(g.scoreBand).toBe("gold");
    expect(g.awardedGrade).toBe("silver");
    expect(g.heldBackBy).toHaveLength(1);
    expect(g.heldBackBy[0].grade).toBe("gold");
    expect(g.heldBackBy[0].gates.map((x) => x.label)).toEqual(["Evidence verified by manufacturer or lab"]);
    expect(g.nextGrade).toMatchObject({ grade: "gold", pointsNeeded: 0 });
  });

  test("verifying the benchmark lifts it to Gold", () => {
    const c = ctx();
    c.evidence = { ...c.evidence, npu_benchmark: "manufacturer" };
    expect(determineGrade(84.2, c, NSF_1_0.grades).awardedGrade).toBe("gold");
  });

  test("an Apple-class 38 TOPS NPU is capped below Gold by the NPU gate", () => {
    const c = ctx({ spec: baseSpec({ npuTops: 38, rootOfTrust: "secure_enclave", secureBoot: true }), evidence: allVerified });
    const g = determineGrade(85, c, NSF_1_0.grades);
    expect(g.awardedGrade).toBe("silver");
    expect(g.heldBackBy[0].gates[0]).toMatchObject({ passed: false, actual: "38 TOPS", required: "≥ 40 TOPS" });
  });

  test("score band equals awarded grade when every gate passes", () => {
    expect(determineGrade(91, ctx({ evidence: allVerified }), NSF_1_0.grades)).toMatchObject({
      scoreBand: "platinum", awardedGrade: "platinum", heldBackBy: [], nextGrade: null,
    });
  });

  test("below 60 is Basic and not certifiable", () => {
    expect(determineGrade(59.9, ctx({ evidence: allVerified }), NSF_1_0.grades)).toMatchObject({ awardedGrade: "basic", certifiable: false });
  });

  test("a null spec value fails a spec gate rather than throwing", () => {
    const c = ctx({ spec: baseSpec({ npuTops: null, rootOfTrust: "pluton", secureBoot: true }), evidence: allVerified });
    expect(determineGrade(85, c, NSF_1_0.grades).awardedGrade).toBe("standard");
  });

  test("a 77.4 Silver device needs 2.6 points for Gold", () => {
    expect(determineGrade(77.4, ctx({ evidence: allVerified }), NSF_1_0.grades).nextGrade).toMatchObject({ grade: "gold", pointsNeeded: 2.6 });
  });

  test("every grade check reports range and gates", () => {
    const g = determineGrade(84.2, ctx(), NSF_1_0.grades);
    expect(g.checks.map((c) => c.grade)).toEqual(["platinum", "gold", "silver", "standard", "basic"]);
    expect(g.checks.find((c) => c.grade === "platinum")!.inRange).toBe(false);
    expect(g.checks.find((c) => c.grade === "silver")!.eligible).toBe(true);
  });
});

describe("checkGate wording", () => {
  test("a one-year warranty reads in the singular", () => {
    const r = checkGate({ kind: "spec_min", field: "warrantyStdYears", min: 3, unit: "years", label: "Standard warranty ≥ 3 years" }, ctx({ spec: baseSpec({ warrantyStdYears: 1 }) }));
    expect(r).toMatchObject({ passed: false, actual: "1 year", required: "≥ 3 years" });
  });
});

describe("evidenceLevelRank", () => {
  test("orders none < submitted < manufacturer < lab", () => {
    expect(["none", "submitted", "manufacturer", "lab"].map((l) => evidenceLevelRank(l as never))).toEqual([0, 1, 2, 3]);
  });
});
