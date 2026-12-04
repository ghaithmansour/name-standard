import { expect, test } from "vitest";
import { needlePosition } from "@/components/hallmark/ScoreScale";
import { NSF_1_0 } from "@/engine/frameworks/nsf-1.0";

const grades = NSF_1_0.grades.map((g) => ({ key: g.key, minScore: g.minScore }));

test("84.2 sits 42% into the Gold segment (4th of 5)", () => {
  expect(needlePosition(84.2, grades)).toBeCloseTo(68.4, 6);
});

test("segment boundaries and extremes", () => {
  expect(needlePosition(0, grades)).toBe(0);
  expect(needlePosition(60, grades)).toBeCloseTo(20, 6);
  expect(needlePosition(90, grades)).toBeCloseTo(80, 6);
  expect(needlePosition(100, grades)).toBeCloseTo(100, 6);
  expect(needlePosition(30, grades)).toBeCloseTo(10, 6);
});
