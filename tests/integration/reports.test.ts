import { beforeAll, describe, expect, test } from "vitest";
import { createTestDb, type Db } from "@/server/db/client";
import * as schema from "@/server/db/schema";
import { renderCertificate, renderComparisonReport, renderEvaluationReport, renderProcurementReport } from "@/server/reports/render";
import { analyzeProcurementRequest } from "@/server/services/analysis";
import { issueCertificate } from "@/server/services/certificates";

const isPdf = (b: Buffer) => b.subarray(0, 5).toString("latin1") === "%PDF-" && b.length > 2000;
/** The supplied logo artwork is embedded as an image (509 × 214 px), not redrawn in type. */
const hasLogo = (b: Buffer) => {
  const s = b.toString("latin1");
  return /\/Subtype \/Image/.test(s) && /\/Width 509\b/.test(s) && /\/Height 214\b/.test(s);
};

describe("PDF reports", () => {
  let db: Db;
  beforeAll(async () => {
    db = await createTestDb();
  });

  test("evaluation, comparison, procurement and certificate PDFs render and are logged", async () => {
    const before = await db.$count(schema.reportLog);

    const evaluation = await renderEvaluationReport(db, "hp-elitebook-x-g1a-14");
    expect(isPdf(evaluation.pdf)).toBe(true);
    expect(evaluation.filename).toMatch(/^name-standard-evaluation-hp-elitebook-x-g1a-14-\d{4}-\d{2}-\d{2}\.pdf$/);

    const comparison = await renderComparisonReport(db, ["hp-elitebook-x-g1a-14", "lenovo-thinkpad-p14s-gen6-amd", "apple-macbook-pro-14-m4-pro", "dell-latitude-7455"]);
    expect(isPdf(comparison.pdf)).toBe(true);

    const proc = await analyzeProcurementRequest(db, {
      title: "Ministry laptop refresh", organization: "Demo ministry", orgType: "government",
      quantity: 250, budgetUsd: 500000, horizonYears: 4, requirements: {}, extendedWarranty: true,
    });
    const procurement = await renderProcurementReport(db, proc.id);
    expect(isPdf(procurement.pdf)).toBe(true);

    const cert = await issueCertificate(db, "hp-zbook-ultra-g1a-14");
    const certificate = await renderCertificate(db, cert.code);
    expect(isPdf(certificate.pdf)).toBe(true);
    expect(certificate.filename).toBe(`name-standard-certificate-${cert.code}.pdf`);

    for (const r of [evaluation, comparison, procurement, certificate]) expect(hasLogo(r.pdf), r.filename).toBe(true);

    expect(await db.$count(schema.reportLog)).toBe(before + 4);
  });

  test("unknown subjects are not found", async () => {
    await expect(renderCertificate(db, "NS-0000-0000-ZZZZ")).rejects.toThrow(/not found/i);
    await expect(renderEvaluationReport(db, "ghost")).rejects.toThrow(/not found/i);
  });
});

describe("GET /api/v1/reports/{kind}", () => {
  test("serves a PDF attachment, and 404s for an unknown certificate or kind", async () => {
    process.env.PGLITE_DIR = "memory";
    const { GET } = await import("@/app/api/v1/reports/[kind]/route");
    const ok = await GET(new Request("http://test/api/v1/reports/evaluation?slug=hp-elitebook-x-g1a-14"), { params: Promise.resolve({ kind: "evaluation" }) });
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toBe("application/pdf");
    expect(ok.headers.get("content-disposition")).toMatch(/^attachment; filename="name-standard-evaluation-/);
    const missing = await GET(new Request("http://test/api/v1/reports/certificate?code=NOPE"), { params: Promise.resolve({ kind: "certificate" }) });
    expect(missing.status).toBe(404);
    const badKind = await GET(new Request("http://test/api/v1/reports/poster"), { params: Promise.resolve({ kind: "poster" }) });
    expect(badKind.status).toBe(404);
  });
});
