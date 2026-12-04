import { ORG_LABEL, type OrgType } from "@/engine/decision";
import { CATEGORY_LABEL } from "@/engine/labels";
import { GRADE_ORDER, type DeviceCategory, type GradeKey } from "@/engine/types";

/** Form values for /procure, as strings for inputs. Built from Decide's query string or a stored analysis. */
export type Os = "windows" | "macos";
export const OS_KEYS: Os[] = ["windows", "macos"];

export interface ProcureFormValues {
  title: string;
  organization: string;
  orgType: OrgType;
  quantity: string;
  budgetUsd: string;
  horizonYears: string;
  minGrade: GradeKey | "";
  categories: DeviceCategory[];
  os: Os[];
  copilotPlus: boolean;
  minRamGb: string;
  maxWeightKg: string;
  minNpuTops: string;
  extendedWarranty: boolean;
  energyPriceUsdPerKwh: string;
  usageHoursPerYear: string;
  extendedWarrantyPctPerYear: string;
}

const ORG_KEYS = Object.keys(ORG_LABEL) as OrgType[];
const CATEGORY_KEYS = Object.keys(CATEGORY_LABEL) as DeviceCategory[];

export const EMPTY_FORM: ProcureFormValues = {
  title: "",
  organization: "",
  orgType: ORG_KEYS[0],
  quantity: "",
  budgetUsd: "",
  horizonYears: "4",
  minGrade: "",
  categories: [],
  os: [],
  copilotPlus: false,
  minRamGb: "",
  maxWeightKg: "",
  minNpuTops: "",
  extendedWarranty: true,
  energyPriceUsdPerKwh: "",
  usageHoursPerYear: "",
  extendedWarrantyPctPerYear: "",
};

type Query = Record<string, string | string[] | undefined>;
const one = (q: Query, k: string) => (typeof q[k] === "string" ? (q[k] as string).trim() : "");
const numeric = (v: string) => (/^\d+(\.\d+)?$/.test(v) ? v : "");
const list = <T extends string>(v: string, allowed: readonly T[]) => v.split(",").filter((x): x is T => (allowed as readonly string[]).includes(x));

/** Values carried over from /decide ("Start procurement"). Unknown or malformed values are ignored. */
export function formFromQuery(q: Query): { values: ProcureFormValues; carried: boolean } {
  const v: ProcureFormValues = { ...EMPTY_FORM };
  const org = one(q, "orgType");
  if ((ORG_KEYS as string[]).includes(org)) v.orgType = org as OrgType;
  v.quantity = numeric(one(q, "quantity"));
  v.budgetUsd = numeric(one(q, "budgetUsd"));
  const grade = one(q, "minGrade");
  if ((GRADE_ORDER as string[]).includes(grade)) v.minGrade = grade as GradeKey;
  v.categories = list(one(q, "categories"), CATEGORY_KEYS);
  v.os = list(one(q, "os"), OS_KEYS);
  v.copilotPlus = one(q, "copilotPlus") === "1";
  v.minRamGb = numeric(one(q, "minRamGb"));
  v.maxWeightKg = numeric(one(q, "maxWeightKg"));
  v.minNpuTops = numeric(one(q, "minNpuTops"));
  const carried = ["orgType", "quantity", "budgetUsd", "minGrade", "categories", "os", "copilotPlus", "minRamGb", "maxWeightKg", "minNpuTops"].some((k) => one(q, k) !== "");
  return { values: v, carried };
}

interface StoredRequest {
  title: string;
  organization: string;
  orgType: OrgType;
  quantity: number;
  budgetUsd: number;
  horizonYears: number;
  minGrade?: GradeKey;
  extendedWarranty: boolean;
  requirements: { os?: Os[]; categories?: DeviceCategory[]; copilotPlus?: boolean; minRamGb?: number; maxWeightKg?: number; minNpuTops?: number };
  assumptions?: { energyPriceUsdPerKwh?: number; usageHoursPerYear?: number; extendedWarrantyPctPerYear?: number };
}

const str = (n: number | undefined) => (n === undefined ? "" : String(n));

/** Values of a stored analysis, so it can be reopened and adjusted. */
export function formFromStored(r: StoredRequest): ProcureFormValues {
  const req = r.requirements ?? {};
  const a = r.assumptions ?? {};
  return {
    title: r.title,
    organization: r.organization,
    orgType: r.orgType,
    quantity: str(r.quantity),
    budgetUsd: str(r.budgetUsd),
    horizonYears: str(r.horizonYears),
    minGrade: r.minGrade ?? "",
    categories: req.categories ?? [],
    os: req.os ?? [],
    copilotPlus: req.copilotPlus ?? false,
    minRamGb: str(req.minRamGb),
    maxWeightKg: str(req.maxWeightKg),
    minNpuTops: str(req.minNpuTops),
    extendedWarranty: r.extendedWarranty,
    energyPriceUsdPerKwh: str(a.energyPriceUsdPerKwh),
    usageHoursPerYear: str(a.usageHoursPerYear),
    extendedWarrantyPctPerYear: str(a.extendedWarrantyPctPerYear),
  };
}
