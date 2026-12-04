import { describe, expect, test } from "vitest";
import { combineDimensions, evaluateDevice } from "@/engine/evaluate";
import { MINI } from "../fixtures/mini-framework";
import { allVerified, baseSpec, noEvidence } from "../fixtures/specs";

describe("combineDimensions", () => {
  test("reproduces the reference total of 84.2", () => {
    const r = combineDimensions([
      { score: 81.0, weight: 30 },
      { score: 88.5, weight: 30 },
      { score: 86.0, weight: 20 },
      { score: 78.0, weight: 10 },
      { score: 83.5, weight: 10 },
    ]);
    expect(r.contributions).toEqual([24.3, 26.55, 17.2, 7.8, 8.35]);
    expect(r.total).toBe(84.2);
  });

  test("rounds half-up at .x5", () => {
    expect(combineDimensions([{ score: 70.5, weight: 50 }, { score: 70.0, weight: 50 }]).total).toBe(70.3);
  });
});

describe("evaluateDevice", () => {
  test("scores the mini framework by hand-checkable arithmetic", () => {
    const spec = baseSpec({ npuTops: 45, secureBoot: true, rootOfTrust: "none", batteryLifeHours: 5 });
    const r = evaluateDevice({ spec, evidence: allVerified }, MINI);
    expect(r.dimensions.map((d) => d.score)).toEqual([45, 50]);
    expect(r.total).toBe(47);
  });

  test("excludes not-applicable criteria and counts missing ones as zero, flagged", () => {
    const spec = baseSpec({ category: "ai_desktop", npuTops: 45, secureBoot: true, rootOfTrust: null });
    const r = evaluateDevice({ spec, evidence: allVerified }, MINI);
    const b = r.dimensions[1];
    expect(b.criteria.find((c) => c.key === "c4")!.status).toBe("not_applicable");
    expect(b.criteria.find((c) => c.key === "c3")!.status).toBe("missing");
    expect(b.score).toBe(50);
    expect(r.dataGaps).toEqual(["c3"]);
  });

  test("an all-null spec scores zero without NaN", () => {
    const r = evaluateDevice({ spec: baseSpec(), evidence: noEvidence }, MINI);
    expect(r.total).toBe(0);
    expect(r.dimensions.every((d) => Number.isFinite(d.score))).toBe(true);
    expect(r.awardedGrade).toBe("basic");
  });

  test("is deterministic, and the input hash changes with the input", () => {
    const spec = baseSpec({ npuTops: 45 });
    const a = evaluateDevice({ spec, evidence: allVerified }, MINI);
    expect(evaluateDevice({ spec, evidence: allVerified }, MINI)).toEqual(a);
    expect(evaluateDevice({ spec: { ...spec, npuTops: 46 }, evidence: allVerified }, MINI).inputHash).not.toBe(a.inputHash);
    expect(evaluateDevice({ spec, evidence: noEvidence }, MINI).inputHash).not.toBe(a.inputHash);
  });

  test("carries framework identity and grade outcome", () => {
    const r = evaluateDevice({ spec: baseSpec({ npuTops: 45, secureBoot: true, rootOfTrust: "pluton", batteryLifeHours: 10 }), evidence: noEvidence }, MINI);
    expect(r.frameworkCode).toBe("MINI");
    expect(r.frameworkVersion).toBe("0.1");
    expect(r.frameworkChecksum).toMatch(/^[0-9a-f]{64}$/);
    expect(r.scoreBand).toBe("gold");
    expect(r.awardedGrade).toBe("silver");
  });
});
