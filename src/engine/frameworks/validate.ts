import { NORMALIZERS_FOR, SPEC_FIELDS } from "../spec-fields";
import { DIMENSION_ORDER, EVIDENCE_TYPES, GRADE_ORDER } from "../types";
import type { FrameworkDefinition, GateDef, Normalizer } from "../types";

export type FrameworkIssue = { path: string; message: string };

const KEY_PATTERN = /^[a-z0-9_]+$/;
const specField = (name: unknown) =>
  typeof name === "string" && Object.hasOwn(SPEC_FIELDS, name) ? SPEC_FIELDS[name as keyof typeof SPEC_FIELDS] : undefined;
const isInt = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n);
const isNum = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const inScoreRange = (n: unknown) => isNum(n) && n >= 0 && n <= 100;

function checkNormalizer(n: Normalizer, path: string, out: FrameworkIssue[]) {
  const add = (sub: string, message: string) => out.push({ path: `${path}.${sub}`, message });
  if (n.kind === "linear" || n.kind === "log" || n.kind === "inverse_linear") {
    if (!isNum(n.min)) add("min", "Enter a minimum for this scale.");
    if (!isNum(n.max)) add("max", "Enter a maximum for this scale.");
    if (isNum(n.min) && isNum(n.max) && n.min >= n.max) add("max", "The maximum must be higher than the minimum.");
    if (n.kind === "log" && isNum(n.min) && n.min <= 0) add("min", "A log scale needs a minimum above 0.");
  } else if (n.kind === "enum_map") {
    const entries = Object.entries(n.map ?? {});
    if (entries.length === 0) add("map", "Add at least one value with a score.");
    for (const [k, score] of entries) {
      if (k.trim() === "") add("map", "Every value needs a name.");
      if (!inScoreRange(score)) add(`map.${k}`, `Score for "${k}" must be between 0 and 100.`);
    }
  } else if (n.kind === "step") {
    if (!Array.isArray(n.steps) || n.steps.length === 0) add("steps", "Add at least one step.");
    else
      n.steps.forEach((s, i) => {
        if (!isNum(s.gte)) out.push({ path: `${path}.steps.${i}.gte`, message: "Enter the value this step starts at." });
        if (!inScoreRange(s.score)) out.push({ path: `${path}.steps.${i}.score`, message: "Step score must be between 0 and 100." });
      });
  }
}

function checkGate(g: GateDef, path: string, out: FrameworkIssue[]) {
  const add = (sub: string, message: string) => out.push({ path: `${path}.${sub}`, message });
  if (typeof g.label !== "string" || g.label.trim() === "") add("label", "Give this gate a label.");
  switch (g.kind) {
    case "dimension_min":
      if (!DIMENSION_ORDER.includes(g.dimension)) add("dimension", "Choose one of the five dimensions.");
      if (!inScoreRange(g.min)) add("min", "The minimum must be between 0 and 100.");
      break;
    case "spec_min":
      if (specField(g.field)?.kind !== "number") add("field", "A minimum gate needs a numeric spec field.");
      if (!isNum(g.min)) add("min", "Enter a minimum value.");
      break;
    case "spec_true":
      if (specField(g.field)?.kind !== "boolean") add("field", "A must-be-true gate needs a yes/no spec field.");
      break;
    case "spec_in": {
      const kind = specField(g.field)?.kind;
      if (kind !== "enum" && kind !== "text") add("field", "An allowed-values gate needs a choice or text spec field.");
      if (!Array.isArray(g.values) || g.values.length === 0) add("values", "Pick at least one allowed value.");
      else if (g.values.some((x) => typeof x !== "string" || x.trim() === "" || x !== x.trim()))
        add("values", "Remove blank values and spaces around values. A value with extra spaces matches no device.");
      break;
    }
    case "evidence":
      if (!Array.isArray(g.types) || g.types.length === 0 || g.types.some((t) => !EVIDENCE_TYPES.includes(t)))
        add("types", "Pick at least one type of evidence.");
      break;
  }
}

export function validateFramework(def: FrameworkDefinition, ctx: { publishedVersions: string[] }): FrameworkIssue[] {
  const out: FrameworkIssue[] = [];
  const add = (path: string, message: string) => out.push({ path, message });

  const version = typeof def.version === "string" ? def.version.trim() : "";
  if (version === "") add("version", "Enter a version.");
  else if (version.length > 20) add("version", "Keep the version to 20 characters or fewer.");
  else if (ctx.publishedVersions.includes(version)) add("version", `Version ${version} is already published. Choose a new version.`);
  if (typeof def.name !== "string" || def.name.trim() === "") add("name", "Enter a name.");
  if (!isInt(def.certificateValidityMonths) || def.certificateValidityMonths < 1 || def.certificateValidityMonths > 60)
    add("certificateValidityMonths", "Certificate validity must be a whole number of months from 1 to 60.");
  if (def.sample !== true) add("sample", "Mark this framework as a sample. Every framework stays a sample for now.");

  // Dimensions
  const dims = def.dimensions ?? [];
  const keys = dims.map((d) => d.key);
  if (dims.length !== DIMENSION_ORDER.length || DIMENSION_ORDER.some((k) => keys.filter((x) => x === k).length !== 1))
    add("dimensions", "Use each of the five dimensions exactly once.");
  let weightSum = 0;
  let weightsValid = true;
  dims.forEach((d, i) => {
    if (!isInt(d.weight) || d.weight < 0) {
      weightsValid = false;
      add(`dimensions.${i}.weight`, "Dimension weight must be a whole number, 0 or more.");
    } else weightSum += d.weight;
  });
  if (weightsValid && weightSum !== 100) add("dimensions", `Dimension weights add up to ${weightSum}%. Make them add up to 100%.`);

  const seenKeys = new Set<string>();
  dims.forEach((d, i) => {
    const criteria = d.criteria ?? [];
    if (!criteria.some((c) => isNum(c.weight) && c.weight > 0))
      add(`dimensions.${i}.criteria`, "Give this dimension at least one criterion with a weight above 0.");
    criteria.forEach((c, j) => {
      const p = `dimensions.${i}.criteria.${j}`;
      if (typeof c.key !== "string" || !KEY_PATTERN.test(c.key)) add(`${p}.key`, "Use lowercase letters, numbers and underscores for the key.");
      else if (seenKeys.has(c.key)) add(`${p}.key`, `The key "${c.key}" is used twice. Make each criterion key unique.`);
      else seenKeys.add(c.key);
      if (typeof c.label !== "string" || c.label.trim() === "") add(`${p}.label`, "Give this criterion a label.");
      if (!isInt(c.weight) || c.weight < 0) add(`${p}.weight`, "Criterion weight must be a whole number, 0 or more.");
      const field = specField(c.field);
      if (!field) add(`${p}.field`, "Choose a spec field from the list.");
      else if (!NORMALIZERS_FOR[field.kind].includes(c.normalizer?.kind))
        add(`${p}.normalizer.kind`, `"${c.normalizer?.kind}" does not suit the ${field.label} field. Choose ${NORMALIZERS_FOR[field.kind].join(", ")}.`);
      if (c.normalizer) checkNormalizer(c.normalizer, `${p}.normalizer`, out);
      if (c.appliesTo != null && c.appliesTo.length === 0)
        add(`${p}.appliesTo`, "Pick at least one category, or leave this criterion applying to all.");
    });
  });

  // Grades
  const grades = def.grades ?? [];
  if (grades.length !== GRADE_ORDER.length || grades.some((g, i) => g.key !== GRADE_ORDER[i]))
    add("grades", "Use the five grades in order: platinum, gold, silver, standard, basic.");
  grades.forEach((g, i) => {
    const p = `grades.${i}`;
    if (!inScoreRange(g.minScore)) add(`${p}.minScore`, "Minimum score must be between 0 and 100.");
    else if (i > 0 && isNum(grades[i - 1].minScore) && g.minScore >= grades[i - 1].minScore)
      add(`${p}.minScore`, "Each grade's minimum score must be lower than the grade above it.");
    if (g.key === "basic") {
      if (g.minScore !== 0) add(`${p}.minScore`, "Basic must start at 0.");
      if (g.certifiable) add(`${p}.certifiable`, "Basic cannot be certifiable.");
    }
    (g.gates ?? []).forEach((gate, k) => checkGate(gate, `${p}.gates.${k}`, out));
  });

  return out;
}

/** "1.0" -> "1.1", "1.9" -> "1.10", "2" -> "2.1". */
export function nextVersion(v: string): string {
  const parts = v.split(".");
  if (parts.length < 2) return `${v}.1`;
  const last = parts[parts.length - 1];
  if (!/^\d+$/.test(last)) return `${v}.1`;
  parts[parts.length - 1] = String(Number(last) + 1);
  return parts.join(".");
}

export function summarizeIssues(n: number): string {
  return `Fix ${n} ${n === 1 ? "problem" : "problems"} before previewing or publishing.`;
}
