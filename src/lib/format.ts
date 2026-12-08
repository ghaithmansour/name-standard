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

/** Date and time of a recorded event, in UTC so every reader and the server agree: "4 Dec, 09:05". */
export function fmtDateTime(iso: string, opts: { year?: boolean; seconds?: boolean } = {}): string {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    ...(opts.year && { year: "numeric" }),
    hour: "2-digit",
    minute: "2-digit",
    ...(opts.seconds && { second: "2-digit" }),
    timeZone: "UTC",
  });
}

/** Score range of a grade as printed on scales and tables: "80–89.9", "90–100", "below 60". */
export function bandRange(bands: readonly { key: GradeKey; minScore: number }[], key: GradeKey): string {
  const asc = [...bands].sort((a, b) => a.minScore - b.minScore);
  const i = asc.findIndex((b) => b.key === key);
  if (i < 0) return "";
  if (asc[i].minScore === 0) return asc[1] ? `below ${asc[1].minScore}` : "";
  const upper = i + 1 < asc.length ? String(Math.round((asc[i + 1].minScore - 0.1) * 10) / 10) : "100";
  return `${asc[i].minScore}–${upper}`;
}

export function fmtMonth(yyyyMm: string): string {
  const [y, m] = yyyyMm.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
}

/** Lower-case a leading capitalised word for use mid-sentence, keeping acronyms ("NPU ≥ 40 TOPS") intact. */
export const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/** A URL-safe address from a name: lower-case, runs of anything but a-z and 0-9 become one dash, at most 80 characters. */
export const slugify = (name: string): string =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");
