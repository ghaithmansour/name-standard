import { CATEGORY_LABEL, valueLabel } from "@/engine/labels";
import { SPEC_FIELDS } from "@/engine/spec-fields";
import type { SpecSnapshot } from "@/engine/types";
import type { DeviceDetail } from "@/server/services/devices";

/** Pure helpers for the staff device form: every input is held as text, then mapped to the API's DeviceInput. */

export type SpecKind = "int" | "num" | "text" | "bool" | "enum";

export interface SpecFormField {
  key: string;
  label: string;
  kind: SpecKind;
  unit?: string;
  /** Choices for an enum, without the "Not stated" choice. */
  options?: { value: string; label: string }[];
  required?: boolean;
  hint?: string;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const enumOptions = (key: keyof typeof SPEC_FIELDS) => (SPEC_FIELDS[key].values ?? []).map((v) => ({ value: v, label: cap(valueLabel(v)) }));
const known = (key: string) => SPEC_FIELDS[key as keyof SpecSnapshot];

function field(key: string, kind: SpecKind, extra: Partial<SpecFormField> = {}): SpecFormField {
  const info = known(key);
  return { key, kind, label: info?.label ?? key, unit: info?.unit, ...extra };
}

export const SPEC_GROUPS: { title: string; fields: SpecFormField[] }[] = [
  {
    title: "Processor and AI",
    fields: [
      field("architecture", "enum", { required: true, options: [{ value: "x86", label: "x86" }, { value: "arm", label: "Arm" }] }),
      field("soc", "text", { label: "Processor (SoC)", required: true }),
      field("cpuCores", "int"),
      field("cpuThreads", "int", { label: "CPU threads", unit: "threads" }),
      field("cpuMaxGhz", "num"),
      field("npuTops", "num"),
      field("platformTops", "num"),
      field("aiPlatform", "enum", { options: enumOptions("aiPlatform") }),
    ],
  },
  {
    title: "Graphics",
    fields: [
      field("gpu", "text", { label: "Graphics processor" }),
      field("gpuClass", "enum", { options: enumOptions("gpuClass") }),
      field("gpuTops", "num", { label: "Graphics AI throughput", unit: "TOPS" }),
    ],
  },
  {
    title: "Memory and storage",
    fields: [
      field("ramGb", "int"),
      field("ramType", "text"),
      field("ramMaxGb", "int", { label: "Maximum memory", unit: "GB" }),
      field("storageGb", "int"),
      field("storageType", "text", { label: "Storage type" }),
    ],
  },
  {
    title: "Body and battery",
    fields: [
      field("display", "text", { label: "Display" }),
      field("weightKg", "num"),
      field("batteryWh", "num", { label: "Battery capacity", unit: "Wh" }),
      field("batteryLifeHours", "num"),
      field("batteryTest", "text", { label: "Battery test method" }),
    ],
  },
  {
    title: "Security",
    fields: [
      field("rootOfTrust", "enum", { options: enumOptions("rootOfTrust") }),
      field("secureBoot", "bool"),
      field("securedCore", "bool"),
      field("fingerprint", "bool"),
      field("irCamera", "bool"),
      field("selfEncryptingDrive", "bool"),
      field("securitySuite", "text"),
    ],
  },
  {
    title: "Manageability and support",
    fields: [
      field("remoteMgmt", "enum", { options: enumOptions("remoteMgmt") }),
      field("zeroTouch", "bool"),
      field("biosRemoteMgmt", "bool"),
      field("mdmSupported", "bool"),
      field("warrantyStdYears", "int"),
      field("warrantyMaxYears", "int"),
    ],
  },
  {
    title: "Durability and sustainability",
    fields: [
      field("milStd810h", "bool"),
      field("epeat", "enum", { options: enumOptions("epeat") }),
      field("energyStar", "bool", { label: "ENERGY STAR" }),
      field("tcoCertified", "bool", { label: "TCO Certified" }),
    ],
  },
];

export const SPEC_FORM_FIELDS = SPEC_GROUPS.flatMap((g) => g.fields);
export const CATEGORY_OPTIONS = (Object.keys(CATEGORY_LABEL) as (keyof typeof CATEGORY_LABEL)[]).map((value) => ({ value, label: CATEGORY_LABEL[value] }));
export const CONFIDENCE_OPTIONS = [
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

/** Value of a three-way boolean select. */
export const BOOL_CHOICES = [
  { value: "", label: "Not stated" },
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
];

export interface VendorOption {
  id: string;
  name: string;
}

export interface DeviceFormValues {
  /** Empty when a new maker is typed in. */
  vendorId: string;
  newVendorName: string;
  newVendorWebsite: string;
  name: string;
  model: string;
  category: string;
  releaseYear: string;
  os: string;
  config: string;
  priceUsd: string;
  priceDate: string;
  priceSourceUrl: string;
  priceNote: string;
  summary: string;
  spec: Record<string, string>;
  sourceUrls: string[];
  confidence: string;
  confidenceNote: string;
}

export function emptyDeviceForm(): DeviceFormValues {
  const spec: Record<string, string> = {};
  for (const f of SPEC_FORM_FIELDS) spec[f.key] = f.key === "architecture" ? "x86" : "";
  return {
    vendorId: "",
    newVendorName: "",
    newVendorWebsite: "",
    name: "",
    model: "",
    category: "ai_laptop",
    releaseYear: "",
    os: "",
    config: "",
    priceUsd: "",
    priceDate: "",
    priceSourceUrl: "",
    priceNote: "",
    summary: "",
    spec,
    sourceUrls: [""],
    confidence: "medium",
    confidenceNote: "",
  };
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));

/** Form values for an existing device. The maker is matched by name against the known makers. */
export function fromDevice(d: DeviceDetail, vendors: VendorOption[]): DeviceFormValues {
  const vendor = vendors.find((v) => v.name === d.vendor);
  const spec: Record<string, string> = {};
  const row = d.spec as unknown as Record<string, unknown>;
  for (const f of SPEC_FORM_FIELDS) spec[f.key] = f.kind === "bool" ? (row[f.key] === true ? "yes" : row[f.key] === false ? "no" : "") : str(row[f.key]);
  return {
    vendorId: vendor?.id ?? "",
    newVendorName: vendor ? "" : d.vendor,
    newVendorWebsite: vendor ? "" : str(d.vendorWebsite),
    name: d.name,
    model: d.model,
    category: d.category,
    releaseYear: str(d.releaseYear),
    os: d.os,
    config: str(d.config),
    priceUsd: str(d.priceUsd),
    priceDate: d.priceDate,
    priceSourceUrl: str(d.priceSourceUrl),
    priceNote: str(d.priceNote),
    summary: str(d.summary),
    spec,
    sourceUrls: d.spec.sourceUrls.length ? [...d.spec.sourceUrls] : [""],
    confidence: d.spec.confidence,
    confidenceNote: str(d.spec.confidenceNote),
  };
}

const orNull = (s: string) => (s.trim() === "" ? null : s.trim());

/** A typed number; blank is null. Text that is not a number is passed through so the API can say so. */
function toNumber(s: string): number | string | null {
  const t = s.replace(/US\$|\$|,|\s/gi, "");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : s.trim();
}

function specValue(f: SpecFormField, raw: string): unknown {
  switch (f.kind) {
    case "int":
    case "num":
      return toNumber(raw);
    case "bool":
      return raw === "yes" ? true : raw === "no" ? false : null;
    case "text":
      return f.required ? raw.trim() : orNull(raw);
    case "enum":
      return f.required ? raw : orNull(raw);
  }
}

/** The request body for the devices API. Blank optional fields become null, never empty strings. */
export function toDeviceInput(v: DeviceFormValues) {
  const spec: Record<string, unknown> = {};
  for (const f of SPEC_FORM_FIELDS) spec[f.key] = specValue(f, v.spec[f.key] ?? "");
  spec.sourceUrls = v.sourceUrls.map((u) => u.trim()).filter(Boolean);
  spec.confidence = v.confidence;
  spec.confidenceNote = orNull(v.confidenceNote);
  return {
    vendor: v.vendorId ? { id: v.vendorId } : { name: v.newVendorName.trim(), website: orNull(v.newVendorWebsite) },
    name: v.name.trim(),
    model: v.model.trim(),
    category: v.category,
    releaseYear: toNumber(v.releaseYear),
    os: v.os.trim(),
    config: orNull(v.config),
    priceUsd: toNumber(v.priceUsd),
    priceDate: v.priceDate.trim(),
    priceSourceUrl: orNull(v.priceSourceUrl),
    priceNote: orNull(v.priceNote),
    summary: orNull(v.summary),
    spec,
  };
}

/** The scored fields of a form, in the shape the scoring engine compares. */
export function snapshotOf(v: DeviceFormValues): SpecSnapshot {
  const out: Record<string, unknown> = { category: v.category };
  for (const key of Object.keys(SPEC_FIELDS)) {
    if (key === "category") continue;
    const f = SPEC_FORM_FIELDS.find((x) => x.key === key);
    out[key] = f ? specValue(f, v.spec[key] ?? "") : null;
  }
  return out as unknown as SpecSnapshot;
}
