import { describe, expect, it } from "vitest";
import { addCriterion, addGate, changeField, moveCriterion, parseValueList, setAt } from "@/components/admin/criteria/edit";
import { NSF_1_0 } from "@/engine/frameworks/nsf-1.0";

const clone = () => structuredClone(NSF_1_0);

describe("criteria edit helpers", () => {
  it("changeField resets a normaliser the new field can't use", () => {
    const def = clone();
    // hardware criterion 0 reads a number field with a numeric scale; switch it to a yes/no field
    const next = changeField(def, 0, 0, "secureBoot");
    expect(next.dimensions[0].criteria[0].field).toBe("secureBoot");
    expect(next.dimensions[0].criteria[0].normalizer.kind).toBe("boolean");
    // a number field keeps a normaliser it can use
    const kept = changeField(def, 0, 0, "ramGb");
    expect(kept.dimensions[0].criteria[0].normalizer).toEqual(def.dimensions[0].criteria[0].normalizer);
  });

  it("moveCriterion reorders within a dimension", () => {
    const def = clone();
    const keys = def.dimensions[0].criteria.map((c) => c.key);
    const next = moveCriterion(def, 0, 0, 2);
    expect(next.dimensions[0].criteria.map((c) => c.key)).toEqual([keys[1], keys[2], keys[0], ...keys.slice(3)]);
    expect(def.dimensions[0].criteria.map((c) => c.key)).toEqual(keys);
  });

  it("setAt updates one nested value without mutating the original", () => {
    const def = clone();
    const next = setAt(def, "grades.1.minScore", 85);
    expect(next.grades[1].minScore).toBe(85);
    expect(def.grades[1].minScore).toBe(80);
    expect(next.grades[0]).toBe(def.grades[0]);
  });

  it("addCriterion and addGate add sensible defaults", () => {
    const def = clone();
    const a = addCriterion(addCriterion(def, 1), 1);
    const added = a.dimensions[1].criteria.slice(-2);
    expect(added.map((c) => c.key)).toEqual(["new_criterion_1", "new_criterion_2"]);
    expect(added[0]).toMatchObject({ weight: 0, field: "cpuCores", normalizer: { kind: "linear", min: 0, max: 1 } });
    const g = addGate(def, 2, "spec_true");
    expect(g.grades[2].gates.length).toBe(def.grades[2].gates.length + 1);
  });
});

describe("parseValueList", () => {
  it("trims each value and drops empty ones", () => {
    expect(parseValueList("LPDDR5x ,LPDDR5")).toEqual(["LPDDR5x", "LPDDR5"]);
    expect(parseValueList(",")).toEqual([]);
    expect(parseValueList(" a, ,b ,")).toEqual(["a", "b"]);
  });
});
