import { describe, expect, test } from "vitest";
import { evaluateDevice } from "@/engine/evaluate";
import { NSF_1_0, frameworkChecksum } from "@/engine/frameworks/nsf-1.0";
import { DIMENSION_ORDER } from "@/engine/types";
import { allVerified, baseSpec, maxSpec, noEvidence, SPEC_KEYS } from "../fixtures/specs";

describe("NSF v1.0 sample framework", () => {
  test("dimension weights are 30/30/20/10/10 and sum to 100", () => {
    expect(NSF_1_0.dimensions.map((d) => d.key)).toEqual(DIMENSION_ORDER);
    expect(NSF_1_0.dimensions.map((d) => d.weight)).toEqual([30, 30, 20, 10, 10]);
  });

  test("criterion keys are unique", () => {
    const keys = NSF_1_0.dimensions.flatMap((d) => d.criteria.map((c) => c.key));
    expect(new Set(keys).size).toBe(keys.length);
  });

  test("grades are ordered platinum→basic with minimum scores 90/80/70/60/0", () => {
    expect(NSF_1_0.grades.map((g) => g.key)).toEqual(["platinum", "gold", "silver", "standard", "basic"]);
    expect(NSF_1_0.grades.map((g) => g.minScore)).toEqual([90, 80, 70, 60, 0]);
    expect(NSF_1_0.grades.find((g) => g.key === "basic")!.certifiable).toBe(false);
  });

  test("every criterion and gate reads a real spec field", () => {
    for (const d of NSF_1_0.dimensions) for (const c of d.criteria) expect(SPEC_KEYS).toContain(c.field);
    for (const g of NSF_1_0.grades) for (const gate of g.gates) if ("field" in gate) expect(SPEC_KEYS).toContain(gate.field);
  });

  test("scores stay within 0–100 for an all-max and an all-null spec", () => {
    const hi = evaluateDevice({ spec: maxSpec(), evidence: allVerified }, NSF_1_0);
    const lo = evaluateDevice({ spec: baseSpec(), evidence: noEvidence }, NSF_1_0);
    expect(hi.total).toBe(100);
    expect(hi.awardedGrade).toBe("platinum");
    expect(lo.total).toBeGreaterThanOrEqual(0);
    for (const r of [hi, lo]) for (const d of r.dimensions) {
      expect(d.score).toBeGreaterThanOrEqual(0);
      expect(d.score).toBeLessThanOrEqual(100);
    }
  });

  test("checksum is a stable SHA-256", () => {
    expect(frameworkChecksum(NSF_1_0)).toMatch(/^[0-9a-f]{64}$/);
    expect(frameworkChecksum(NSF_1_0)).toBe(frameworkChecksum(structuredClone(NSF_1_0)));
  });
});
