import { canonicalJson, sha256Hex } from "./canonical";
import type { GradeKey } from "./types";

export const SPECIMEN_NOTICE =
  "Specimen — issued under sample criteria for demonstration; not a certification of the named product.";

/** Everything a certificate asserts. Its canonical JSON is what the fingerprint seals. */
export interface CertificatePayload {
  code: string;
  deviceSlug: string;
  deviceName: string;
  frameworkCode: string;
  frameworkVersion: string;
  frameworkChecksum: string;
  inputHash: string;
  score: number;
  grade: GradeKey;
  issuedAt: string;
  expiresAt: string;
  specimen: true;
}

export type CertificateState = "valid" | "expired" | "revoked" | "superseded" | "tampered" | "not_found";

const pad = (n: number) => String(n).padStart(2, "0");

/** NS-YYYY-MMDD-XXXX, where XXXX is the first 4 hex digits of sha256(seed), upper-case. UTC date. */
export function certificateCode(issuedAt: Date, seed: string): string {
  const y = issuedAt.getUTCFullYear();
  const md = `${pad(issuedAt.getUTCMonth() + 1)}${pad(issuedAt.getUTCDate())}`;
  return `NS-${y}-${md}-${sha256Hex(seed).slice(0, 4).toUpperCase()}`;
}

/** Add calendar months to a YYYY-MM-DD date, clamping to the last day of shorter months. */
export function addMonths(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const targetMonthIndex = m - 1 + months;
  const ty = y + Math.floor(targetMonthIndex / 12);
  const tm = ((targetMonthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return `${ty}-${pad(tm + 1)}-${pad(Math.min(d, lastDay))}`;
}

export function fingerprint(p: CertificatePayload): string {
  return sha256Hex(canonicalJson(p));
}

export function normalizeCode(input: string): string {
  return input.trim().toUpperCase();
}

/** Indexed copies of sealed fields kept in their own columns; they must agree with the payload. */
export type CertificateColumns = Pick<CertificatePayload, "code" | "grade" | "score" | "issuedAt" | "expiresAt">;

/**
 * Integrity first (a tampered record is reported as tampered whatever its status): the payload
 * must match its fingerprint and any stored column copies must match the payload. Then
 * lifecycle: revoked, superseded, expired, valid. `today` is YYYY-MM-DD.
 */
export function verifyCertificate(
  stored: { payload: CertificatePayload; fingerprint: string; status: "active" | "superseded" | "revoked"; columns?: CertificateColumns } | null,
  today: string,
): { state: CertificateState; recomputed: string | null } {
  if (!stored) return { state: "not_found", recomputed: null };
  const recomputed = fingerprint(stored.payload);
  if (recomputed !== stored.fingerprint) return { state: "tampered", recomputed };
  const c = stored.columns;
  const p = stored.payload;
  if (c && (c.code !== p.code || c.grade !== p.grade || c.score !== p.score || c.issuedAt !== p.issuedAt || c.expiresAt !== p.expiresAt)) {
    return { state: "tampered", recomputed };
  }
  if (stored.status === "revoked") return { state: "revoked", recomputed };
  if (stored.status === "superseded") return { state: "superseded", recomputed };
  if (today > stored.payload.expiresAt) return { state: "expired", recomputed };
  return { state: "valid", recomputed };
}
