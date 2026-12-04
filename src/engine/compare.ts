import { roundHalfUp } from "./round";
import { GRADE_ORDER, type DimensionKey, type EvaluationResult, type SpecSnapshot } from "./types";

export interface CompareDevice {
  slug: string;
  name: string;
  vendor: string;
  priceUsd: number;
  spec: SpecSnapshot;
  evaluation: EvaluationResult;
}

type Value = number | string | boolean | null;

export interface CompareRow {
  group: "overview" | DimensionKey;
  key: string;
  label: string;
  unit?: string;
  better: "higher" | "lower" | "none";
  values: Value[];
  best: number[];
  deltas: (number | null)[];
  allEqual: boolean;
}

export interface Comparison {
  devices: Pick<CompareDevice, "slug" | "name" | "vendor" | "priceUsd">[];
  baselineIndex: number;
  rows: CompareRow[];
}

export class CompareError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CompareError";
  }
}

interface RowDef {
  group: CompareRow["group"];
  key: string;
  label: string;
  unit?: string;
  better: CompareRow["better"];
  get: (d: CompareDevice) => Value;
  /** Ordering key for non-numeric values that still have a better/worse (e.g. grades). */
  rank?: (v: Value) => number;
}

const dim = (d: CompareDevice, k: DimensionKey) => d.evaluation.dimensions.find((x) => x.key === k)?.score ?? null;

export const COMPARE_ROWS: RowDef[] = [
  { group: "overview", key: "total_score", label: "Total score", better: "higher", get: (d) => d.evaluation.total },
  {
    group: "overview",
    key: "grade",
    label: "Awarded grade",
    better: "higher",
    get: (d) => d.evaluation.awardedGrade,
    rank: (v) => GRADE_ORDER.length - GRADE_ORDER.indexOf(v as (typeof GRADE_ORDER)[number]),
  },
  { group: "overview", key: "price", label: "Indicative price", unit: "USD", better: "lower", get: (d) => d.priceUsd },
  { group: "hardware", key: "hardware", label: "Hardware performance", better: "higher", get: (d) => dim(d, "hardware") },
  { group: "ai", key: "ai", label: "AI capability", better: "higher", get: (d) => dim(d, "ai") },
  { group: "security", key: "security", label: "Security", better: "higher", get: (d) => dim(d, "security") },
  { group: "manageability", key: "manageability", label: "Manageability", better: "higher", get: (d) => dim(d, "manageability") },
  { group: "usability", key: "usability", label: "Business usability", better: "higher", get: (d) => dim(d, "usability") },
  { group: "ai", key: "npu_tops", label: "NPU throughput", unit: "TOPS", better: "higher", get: (d) => d.spec.npuTops },
  { group: "ai", key: "platform_tops", label: "Platform AI throughput", unit: "TOPS", better: "higher", get: (d) => d.spec.platformTops },
  { group: "hardware", key: "ram", label: "Memory", unit: "GB", better: "higher", get: (d) => d.spec.ramGb },
  { group: "hardware", key: "storage", label: "Storage", unit: "GB", better: "higher", get: (d) => d.spec.storageGb },
  { group: "hardware", key: "cpu_cores", label: "CPU cores", better: "higher", get: (d) => d.spec.cpuCores },
  { group: "usability", key: "weight", label: "Weight", unit: "kg", better: "lower", get: (d) => d.spec.weightKg },
  { group: "usability", key: "battery", label: "Battery life (claimed)", unit: "h", better: "higher", get: (d) => d.spec.batteryLifeHours },
  { group: "security", key: "root_of_trust", label: "Hardware root of trust", better: "none", get: (d) => d.spec.rootOfTrust },
  { group: "manageability", key: "remote_mgmt", label: "Remote management", better: "none", get: (d) => d.spec.remoteMgmt },
  { group: "usability", key: "warranty_std", label: "Standard warranty", unit: "years", better: "higher", get: (d) => d.spec.warrantyStdYears },
];

function bestIndices(def: RowDef, values: Value[]): number[] {
  if (def.better === "none") return [];
  const ranked = values.map((v, i) => ({ i, r: v === null ? null : def.rank ? def.rank(v) : typeof v === "number" ? v : null }));
  const known = ranked.filter((x): x is { i: number; r: number } => x.r !== null);
  if (known.length === 0) return [];
  const target = def.better === "higher" ? Math.max(...known.map((x) => x.r)) : Math.min(...known.map((x) => x.r));
  return known.filter((x) => x.r === target).map((x) => x.i);
}

/** Most devices one comparison (and the compare tray) can hold. */
export const COMPARE_LIMIT = 4;

export function compareDevices(devices: CompareDevice[], baselineSlug?: string): Comparison {
  if (devices.length < 2 || devices.length > COMPARE_LIMIT) throw new CompareError(`Compare between 2 and ${COMPARE_LIMIT} devices.`);
  const slugs = devices.map((d) => d.slug);
  if (new Set(slugs).size !== slugs.length) throw new CompareError("Each device can only be compared once.");
  const baselineIndex = baselineSlug === undefined ? 0 : slugs.indexOf(baselineSlug);
  if (baselineIndex === -1) throw new CompareError(`Baseline device ${baselineSlug} is not in the comparison.`);

  const rows: CompareRow[] = COMPARE_ROWS.map((def) => {
    const values = devices.map(def.get);
    const base = values[baselineIndex];
    const deltas = values.map((v) => (typeof v === "number" && typeof base === "number" ? roundHalfUp(v - base, 2) : null));
    return {
      group: def.group,
      key: def.key,
      label: def.label,
      unit: def.unit,
      better: def.better,
      values,
      best: bestIndices(def, values),
      deltas,
      allEqual: values.every((v) => v === values[0]),
    };
  });

  return {
    devices: devices.map(({ slug, name, vendor, priceUsd }) => ({ slug, name, vendor, priceUsd })),
    baselineIndex,
    rows,
  };
}
