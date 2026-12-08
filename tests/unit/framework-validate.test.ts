import { describe, expect, it } from "vitest";
import { NSF_1_0 } from "@/engine/frameworks/nsf-1.0";
import { nextVersion, summarizeIssues, validateFramework } from "@/engine/frameworks/validate";
import { SPEC_FIELDS } from "@/engine/spec-fields";
import type { FrameworkDefinition } from "@/engine/types";

const ctx = { publishedVersions: ["1.0"] };
const clone = (): FrameworkDefinition => {
  const d = structuredClone(NSF_1_0);
  d.version = "1.1";
  return d;
};
const paths = (d: FrameworkDefinition, c = ctx) => validateFramework(d, c).map((i) => i.path);

describe("validateFramework", () => {
  it("NSF 1.0 passes validation", () => {
    expect(validateFramework(NSF_1_0, { publishedVersions: [] })).toEqual([]);
  });

  it("a clean copy with a new version passes", () => {
    expect(validateFramework(clone(), ctx)).toEqual([]);
  });

  it("flags dimension weights that do not add up to 100", () => {
    const d = clone();
    d.dimensions[0].weight = 29;
    const issues = validateFramework(d, ctx);
    expect(issues).toContainEqual({ path: "dimensions", message: "Dimension weights add up to 99%. Make them add up to 100%." });
  });

  it("flags min not below max", () => {
    const d = clone();
    d.dimensions[1].criteria[0].normalizer = { kind: "log", min: 60, max: 10 };
    expect(paths(d)).toContain("dimensions.1.criteria.0.normalizer.max");
  });

  it("flags an unknown field", () => {
    const d = clone();
    (d.dimensions[0].criteria[0] as { field: string }).field = "nope";
    expect(paths(d)).toContain("dimensions.0.criteria.0.field");
  });

  it("flags a boolean field with a log normaliser", () => {
    const d = clone();
    d.dimensions[2].criteria[1].normalizer = { kind: "log", min: 1, max: 10 };
    expect(paths(d)).toContain("dimensions.2.criteria.1.normalizer.kind");
  });

  it("flags a duplicate criterion key", () => {
    const d = clone();
    d.dimensions[1].criteria[0].key = "cpu_cores";
    expect(paths(d)).toContain("dimensions.1.criteria.0.key");
  });

  it("flags bands that do not descend", () => {
    const d = clone();
    d.grades[1].minScore = 95;
    expect(paths(d)).toContain("grades.1.minScore");
  });

  it("flags a certifiable Basic grade", () => {
    const d = clone();
    d.grades[4].certifiable = true;
    expect(paths(d)).toContain("grades.4.certifiable");
  });

  it("flags a spec_min gate on a boolean field", () => {
    const d = clone();
    d.grades[1].gates[4] = { kind: "spec_min", field: "secureBoot", min: 1, label: "Secure boot" };
    expect(paths(d)).toContain("grades.1.gates.4.field");
  });

  it("flags a version that is already published", () => {
    const d = clone();
    d.version = "1.0";
    expect(paths(d)).toContain("version");
  });

  it("flags sample false", () => {
    const d = clone();
    d.sample = false;
    expect(paths(d)).toContain("sample");
  });
});

describe("nextVersion", () => {
  it("bumps the last part", () => {
    expect(nextVersion("1.0")).toBe("1.1");
    expect(nextVersion("1.9")).toBe("1.10");
    expect(nextVersion("2")).toBe("2.1");
  });
});

describe("summarizeIssues", () => {
  it("pluralises", () => {
    expect(summarizeIssues(3)).toBe("Fix 3 problems before previewing or publishing.");
    expect(summarizeIssues(1)).toBe("Fix 1 problem before previewing or publishing.");
  });
});

describe("SPEC_FIELDS", () => {
  it("has all 28 spec keys", () => {
    expect(Object.keys(SPEC_FIELDS)).toHaveLength(28);
  });
});
