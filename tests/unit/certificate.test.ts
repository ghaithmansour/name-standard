import { describe, expect, test } from "vitest";
import {
  addMonths,
  certificateCode,
  fingerprint,
  normalizeCode,
  SPECIMEN_NOTICE,
  verifyCertificate,
  type CertificatePayload,
} from "@/engine/certificate";

const payload = (o: Partial<CertificatePayload> = {}): CertificatePayload => ({
  code: "NS-2026-1204-7F3A",
  deviceSlug: "hp-elitebook-ultra-g1q",
  deviceName: "HP EliteBook Ultra G1q",
  frameworkCode: "NSF",
  frameworkVersion: "1.0",
  frameworkChecksum: "a".repeat(64),
  inputHash: "b".repeat(64),
  score: 84.2,
  grade: "silver",
  issuedAt: "2026-12-04",
  expiresAt: "2028-12-04",
  specimen: true,
  ...o,
});

describe("certificateCode", () => {
  test("formats NS-YYYY-MMDD-XXXX from the UTC date", () => {
    expect(certificateCode(new Date("2026-12-04T10:00:00Z"), "eval-1")).toMatch(/^NS-2026-1204-[0-9A-F]{4}$/);
  });
  test("is deterministic per seed and differs across seeds", () => {
    const d = new Date("2026-12-04T10:00:00Z");
    expect(certificateCode(d, "eval-1")).toBe(certificateCode(d, "eval-1"));
    expect(certificateCode(d, "eval-1")).not.toBe(certificateCode(d, "eval-2"));
  });
});

describe("addMonths", () => {
  test("adds whole months", () => expect(addMonths("2026-12-04", 24)).toBe("2028-12-04"));
  test("clamps to the end of shorter months", () => expect(addMonths("2026-01-31", 1)).toBe("2026-02-28"));
});

describe("fingerprint", () => {
  test("is a SHA-256 hex independent of key order", () => {
    const p = payload();
    const reordered = Object.fromEntries(Object.entries(p).reverse()) as CertificatePayload;
    expect(fingerprint(p)).toMatch(/^[0-9a-f]{64}$/);
    expect(fingerprint(reordered)).toBe(fingerprint(p));
  });
});

describe("verifyCertificate", () => {
  const stored = (o: Partial<{ status: "active" | "superseded" | "revoked"; p: CertificatePayload; fp: string }> = {}) => {
    const p = o.p ?? payload();
    return { payload: p, fingerprint: o.fp ?? fingerprint(p), status: o.status ?? "active" };
  };

  test("valid", () => expect(verifyCertificate(stored(), "2027-01-01").state).toBe("valid"));
  test("not_found", () => expect(verifyCertificate(null, "2027-01-01")).toEqual({ state: "not_found", recomputed: null }));
  test("tampered when the payload no longer matches its fingerprint", () => {
    const s = stored();
    s.payload = { ...s.payload, score: 99 };
    expect(verifyCertificate(s, "2027-01-01").state).toBe("tampered");
  });
  test("tampered when a stored column disagrees with the sealed payload", () => {
    const s = stored();
    expect(verifyCertificate({ ...s, columns: { code: s.payload.code, grade: "platinum", score: 99.9, issuedAt: s.payload.issuedAt, expiresAt: s.payload.expiresAt } }, "2027-01-01").state).toBe("tampered");
    expect(verifyCertificate({ ...s, columns: { code: s.payload.code, grade: s.payload.grade, score: s.payload.score, issuedAt: s.payload.issuedAt, expiresAt: s.payload.expiresAt } }, "2027-01-01").state).toBe("valid");
  });
  test("revoked", () => expect(verifyCertificate(stored({ status: "revoked" }), "2027-01-01").state).toBe("revoked"));
  test("superseded", () => expect(verifyCertificate(stored({ status: "superseded" }), "2027-01-01").state).toBe("superseded"));
  test("expired after the expiry date", () => {
    expect(verifyCertificate(stored(), "2028-12-04").state).toBe("valid");
    expect(verifyCertificate(stored(), "2028-12-05").state).toBe("expired");
  });
});

describe("normalizeCode", () => {
  test("trims and upper-cases", () => expect(normalizeCode("  ns-2026-1204-7f3a ")).toBe("NS-2026-1204-7F3A"));
});

test("specimen notice wording is fixed", () => {
  expect(SPECIMEN_NOTICE).toBe("Specimen — issued under sample criteria for demonstration; not a certification of the named product.");
});
