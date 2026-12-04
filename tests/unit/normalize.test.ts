import { describe, expect, test } from "vitest";
import { normalize } from "@/engine/normalize";

describe("normalize", () => {
  test("linear maps into 0–100 and clamps", () => {
    expect(normalize(45, { kind: "linear", min: 0, max: 100 })).toBe(45);
    expect(normalize(150, { kind: "linear", min: 0, max: 100 })).toBe(100);
    expect(normalize(-5, { kind: "linear", min: 0, max: 100 })).toBe(0);
  });

  test("inverse_linear rewards lower values", () => {
    expect(normalize(1.0, { kind: "inverse_linear", min: 1.0, max: 2.2 })).toBe(100);
    expect(normalize(2.2, { kind: "inverse_linear", min: 1.0, max: 2.2 })).toBe(0);
    expect(normalize(1.6, { kind: "inverse_linear", min: 1.0, max: 2.2 })).toBeCloseTo(50, 6);
  });

  test("log gives diminishing returns", () => {
    expect(normalize(40, { kind: "log", min: 10, max: 80 })).toBeCloseTo(66.667, 2);
    expect(normalize(5, { kind: "log", min: 10, max: 80 })).toBe(0);
    expect(normalize(200, { kind: "log", min: 10, max: 80 })).toBe(100);
  });

  test("boolean", () => {
    expect(normalize(true, { kind: "boolean" })).toBe(100);
    expect(normalize(false, { kind: "boolean" })).toBe(0);
  });

  test("enum_map with unknown key scoring zero", () => {
    expect(normalize("pluton", { kind: "enum_map", map: { pluton: 100 } })).toBe(100);
    expect(normalize("weird", { kind: "enum_map", map: { pluton: 100 } })).toBe(0);
  });

  test("step picks the highest threshold met", () => {
    const steps = [{ gte: 64, score: 100 }, { gte: 32, score: 80 }, { gte: 0, score: 20 }];
    expect(normalize(32, { kind: "step", steps })).toBe(80);
    expect(normalize(128, { kind: "step", steps })).toBe(100);
    expect(normalize(8, { kind: "step", steps })).toBe(20);
  });

  test("present scores a non-empty string", () => {
    expect(normalize("HP Wolf Security", { kind: "present" })).toBe(100);
    expect(normalize("", { kind: "present" })).toBe(0);
  });

  test("null and undefined are missing, not zero", () => {
    expect(normalize(null, { kind: "linear", min: 0, max: 1 })).toBeNull();
    expect(normalize(undefined, { kind: "boolean" })).toBeNull();
  });
});
