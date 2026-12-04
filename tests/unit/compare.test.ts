import { describe, expect, test } from "vitest";
import { compareDevices, CompareError, type CompareDevice } from "@/engine/compare";
import { evaluateDevice } from "@/engine/evaluate";
import { NSF_1_0 } from "@/engine/frameworks/nsf-1.0";
import type { SpecSnapshot } from "@/engine/types";
import { allVerified, baseSpec } from "../fixtures/specs";

const device = (slug: string, priceUsd: number, spec: Partial<SpecSnapshot>): CompareDevice => {
  const s = baseSpec(spec);
  return { slug, name: slug.toUpperCase(), vendor: "V", priceUsd, spec: s, evaluation: evaluateDevice({ spec: s, evidence: allVerified }, NSF_1_0) };
};

const a = device("a", 2000, { npuTops: 45, ramGb: 32, weightKg: 1.3, rootOfTrust: "pluton" });
const b = device("b", 1500, { npuTops: 45, ramGb: 16, weightKg: 1.1, rootOfTrust: "pluton" });
const c = device("c", 2500, { npuTops: 50, ramGb: 64, weightKg: null, rootOfTrust: "dtpm2" });

const row = (key: string, devices = [a, b, c], baseline?: string) => compareDevices(devices, baseline).rows.find((r) => r.key === key)!;

describe("compareDevices validation", () => {
  test("rejects fewer than 2 devices", () => expect(() => compareDevices([a])).toThrow(CompareError));
  test("rejects more than 4 devices", () => {
    expect(() => compareDevices([a, b, c, device("d", 1, {}), device("e", 1, {})])).toThrow(CompareError);
  });
  test("rejects duplicate slugs", () => expect(() => compareDevices([a, a])).toThrow(CompareError));
  test("rejects an unknown baseline", () => expect(() => compareDevices([a, b], "zzz")).toThrow(CompareError));
});

describe("compareDevices rows", () => {
  test("price: lower is better", () => {
    const r = row("price");
    expect(r.better).toBe("lower");
    expect(r.best).toEqual([1]);
  });

  test("ties mark every best index", () => {
    expect(row("npu_tops", [a, b]).best).toEqual([0, 1]);
  });

  test("deltas are relative to the baseline (first device by default)", () => {
    expect(row("ram").deltas).toEqual([0, -16, 32]);
    expect(row("ram", [a, b, c], "b").deltas).toEqual([16, 0, 48]);
    expect(compareDevices([a, b, c], "b").baselineIndex).toBe(1);
  });

  test("null values are never chosen as best and have null deltas", () => {
    const r = row("weight");
    expect(r.best).toEqual([1]);
    expect(r.deltas[2]).toBeNull();
  });

  test("allEqual flags rows with no difference", () => {
    expect(row("npu_tops", [a, b]).allEqual).toBe(true);
    expect(row("ram", [a, b]).allEqual).toBe(false);
  });

  test("categorical rows have no best and no deltas", () => {
    const r = row("root_of_trust");
    expect(r.better).toBe("none");
    expect(r.best).toEqual([]);
    expect(r.deltas).toEqual([null, null, null]);
  });

  test("includes overview, all five dimensions and key specs", () => {
    const keys = compareDevices([a, b]).rows.map((r) => r.key);
    expect(keys).toEqual(expect.arrayContaining(["total_score", "grade", "price", "hardware", "ai", "security", "manageability", "usability", "npu_tops"]));
    expect(keys.length).toBeGreaterThanOrEqual(15);
  });
});
