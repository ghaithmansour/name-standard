import { SPEC_FIELDS, NORMALIZERS_FOR } from "@/engine/spec-fields";
import { DIMENSION_ORDER } from "@/engine/types";
import type { CriterionDef, FrameworkDefinition, GateDef, Normalizer, SpecSnapshot } from "@/engine/types";

/** Pure, immutable updaters for the criteria editor. Each returns a new definition and leaves its input untouched. */

type Path = string | (string | number)[];

const segments = (path: Path): (string | number)[] => (typeof path === "string" ? path.split(".").map((s) => (/^\d+$/.test(s) ? Number(s) : s)) : path);

function assign(node: unknown, segs: (string | number)[], value: unknown): unknown {
  if (segs.length === 0) return value;
  const [head, ...rest] = segs;
  if (Array.isArray(node)) {
    const copy = node.slice();
    copy[head as number] = assign(copy[head as number], rest, value);
    return copy;
  }
  const obj = (node ?? {}) as Record<string, unknown>;
  return { ...obj, [head]: assign(obj[head as string], rest, value) };
}

/** Set one nested value by path, e.g. `dimensions.0.criteria.1.weight`. */
export function setAt(def: FrameworkDefinition, path: Path, value: unknown): FrameworkDefinition {
  return assign(def, segments(path), value) as FrameworkDefinition;
}

export const FIRST_NUMBER_FIELD = (Object.keys(SPEC_FIELDS) as (keyof SpecSnapshot)[]).find((k) => SPEC_FIELDS[k].kind === "number")!;

export function defaultNormalizer(kind: Normalizer["kind"]): Normalizer {
  switch (kind) {
    case "linear":
    case "log":
    case "inverse_linear":
      return { kind, min: kind === "log" ? 1 : 0, max: kind === "log" ? 10 : 1 };
    case "enum_map":
      return { kind, map: {} };
    case "step":
      return { kind, steps: [{ gte: 0, score: 0 }] };
    default:
      return { kind };
  }
}

function mapCriteria(def: FrameworkDefinition, dim: number, fn: (c: CriterionDef[]) => CriterionDef[]): FrameworkDefinition {
  return { ...def, dimensions: def.dimensions.map((d, i) => (i === dim ? { ...d, criteria: fn(d.criteria) } : d)) };
}

export function addCriterion(def: FrameworkDefinition, dimIndex: number): FrameworkDefinition {
  const used = new Set(def.dimensions.flatMap((d) => d.criteria.map((c) => c.key)));
  let n = 1;
  while (used.has(`new_criterion_${n}`)) n += 1;
  const criterion: CriterionDef = {
    key: `new_criterion_${n}`,
    label: "New criterion",
    field: FIRST_NUMBER_FIELD,
    weight: 0,
    normalizer: { kind: "linear", min: 0, max: 1 },
  };
  return mapCriteria(def, dimIndex, (c) => [...c, criterion]);
}

export function removeCriterion(def: FrameworkDefinition, dim: number, index: number): FrameworkDefinition {
  return mapCriteria(def, dim, (c) => c.filter((_, i) => i !== index));
}

export function moveCriterion(def: FrameworkDefinition, dim: number, from: number, to: number): FrameworkDefinition {
  return mapCriteria(def, dim, (c) => {
    if (from === to || from < 0 || to < 0 || from >= c.length || to >= c.length) return c;
    const copy = c.slice();
    const [item] = copy.splice(from, 1);
    copy.splice(to, 0, item);
    return copy;
  });
}

/** Change the spec field a criterion reads. A normaliser the new field can't use is reset to the first allowed kind. */
export function changeField(def: FrameworkDefinition, dim: number, crit: number, field: keyof SpecSnapshot): FrameworkDefinition {
  const info = SPEC_FIELDS[field];
  return mapCriteria(def, dim, (cs) =>
    cs.map((c, i) => {
      if (i !== crit) return c;
      const allowed = NORMALIZERS_FOR[info.kind];
      const normalizer = allowed.includes(c.normalizer.kind) ? c.normalizer : defaultNormalizer(allowed[0]);
      return { ...c, field, normalizer, ...(info.unit ? { unit: info.unit } : {}) };
    }),
  );
}

export function defaultGate(kind: GateDef["kind"]): GateDef {
  switch (kind) {
    case "dimension_min":
      return { kind, dimension: DIMENSION_ORDER[0], min: 0, label: "" };
    case "spec_min":
      return { kind, field: FIRST_NUMBER_FIELD, min: 0, label: "" };
    case "spec_true":
      return { kind, field: (Object.keys(SPEC_FIELDS) as (keyof SpecSnapshot)[]).find((k) => SPEC_FIELDS[k].kind === "boolean")!, label: "" };
    case "spec_in":
      return { kind, field: "rootOfTrust", values: [], label: "" };
    case "evidence":
      return { kind, types: [], minLevel: "submitted", label: "" };
  }
}

export function addGate(def: FrameworkDefinition, gradeIndex: number, kind: GateDef["kind"]): FrameworkDefinition {
  return { ...def, grades: def.grades.map((g, i) => (i === gradeIndex ? { ...g, gates: [...g.gates, defaultGate(kind)] } : g)) };
}

export function removeGate(def: FrameworkDefinition, gradeIndex: number, gateIndex: number): FrameworkDefinition {
  return { ...def, grades: def.grades.map((g, i) => (i === gradeIndex ? { ...g, gates: g.gates.filter((_, k) => k !== gateIndex) } : g)) };
}

/** "a, b ,," -> ["a", "b"]: each value trimmed, empty ones dropped. */
export function parseValueList(text: string): string[] {
  return text.split(",").map((s) => s.trim()).filter((s) => s !== "");
}
