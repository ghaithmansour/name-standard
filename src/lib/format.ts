import { formatUsd, GRADE_LABEL, valueLabel } from "@/engine/labels";
import type { GradeKey } from "@/engine/types";

/** Display formatting shared by the UI and the PDF reports. */

export const fmtScore = (n: number | null | undefined) => (n === null || n === undefined ? "—" : n.toFixed(1));

export function fmtValue(v: unknown, unit?: string): string {
  if (v === null || v === undefined) return "not stated";
  if (unit === "USD" && typeof v === "number") return formatUsd(v);
  if (unit === "years" && v === 1) return "1 year";
  if (typeof v === "number") return unit ? `${Number.isInteger(v) ? v : v.toFixed(v < 10 ? 2 : 1).replace(/\.?0+$/, "")} ${unit}` : String(v);
  if (typeof v === "string" && v in GRADE_LABEL) return GRADE_LABEL[v as GradeKey];
  return valueLabel(v);
}

export function fmtDelta(d: number | null, unit?: string): string {
  if (d === null || d === 0) return "";
  const sign = d > 0 ? "+" : "−";
  const abs = Math.abs(d);
  if (unit === "USD") return `${sign}${formatUsd(abs)}`;
  return `${sign}${Number.isInteger(abs) ? abs : abs.toFixed(abs < 10 ? 2 : 1).replace(/\.?0+$/, "")}${unit ? ` ${unit}` : ""}`;
}

export function fmtDate(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function fmtMonth(yyyyMm: string): string {
  const [y, m] = yyyyMm.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
}

/** Lower-case a leading capitalised word for use mid-sentence, keeping acronyms ("NPU ≥ 40 TOPS") intact. */
export const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
