import { renderToBuffer } from "@react-pdf/renderer";
import QRCode from "qrcode";
import { createElement, type ReactElement } from "react";
import type { DocumentProps } from "@react-pdf/renderer";
import { sha256Hex } from "@/engine/canonical";
import type { Db } from "../db/client";
import { reportLog } from "../db/schema";
import { NotFoundError } from "../errors";
import { compareBySlugs, getProcurementRequest } from "../services/analysis";
import { todayIso, verifyCertificateByCode } from "../services/certificates";
import { getDevice } from "../services/devices";
import { CertificateDocument } from "./certificate-document";
import { ComparisonReport } from "./comparison-report";
import { EvaluationReport } from "./evaluation-report";
import { ProcurementReport } from "./procurement-report";
import { registerFonts } from "./theme";

type Rendered = { pdf: Buffer; filename: string };

async function render(db: Db, kind: (typeof reportLog.$inferInsert)["kind"], subject: Record<string, unknown>, doc: ReactElement<DocumentProps>, filename: string): Promise<Rendered> {
  registerFonts();
  const pdf = await renderToBuffer(doc);
  await db.insert(reportLog).values({ kind, subject, sha256: sha256Hex(pdf.toString("latin1")) });
  return { pdf, filename };
}

/** Base of certificate QR links: PUBLIC_BASE_URL, else the Vercel production domain (a system variable), else the dev server.
 *  A bare host gets https, since a QR link without a scheme is not opened as a web address. */
export const publicBaseUrl = () => {
  const base = process.env.PUBLIC_BASE_URL?.trim() || process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() || "http://localhost:3000";
  return (/^https?:\/\//i.test(base) ? base : `https://${base}`).replace(/\/+$/, "");
};

export async function renderEvaluationReport(db: Db, slug: string): Promise<Rendered> {
  const device = await getDevice(db, slug);
  if (!device?.evaluation) throw new NotFoundError(`Device ${slug} was not found or has not been evaluated.`);
  const now = new Date().toISOString();
  return render(db, "evaluation", { slug, evaluationId: device.evaluation.id }, createElement(EvaluationReport, { device, generatedAt: now }) as ReactElement<DocumentProps>, `name-standard-evaluation-${slug}-${now.slice(0, 10)}.pdf`);
}

export async function renderComparisonReport(db: Db, slugs: string[]): Promise<Rendered> {
  const comparison = await compareBySlugs(db, slugs);
  const now = new Date().toISOString();
  return render(db, "comparison", { slugs }, createElement(ComparisonReport, { comparison, generatedAt: now }) as ReactElement<DocumentProps>, `name-standard-comparison-${now.slice(0, 10)}.pdf`);
}

export async function renderProcurementReport(db: Db, id: string): Promise<Rendered> {
  const p = await getProcurementRequest(db, id);
  const now = new Date().toISOString();
  return render(db, "procurement", { id }, createElement(ProcurementReport, { p, generatedAt: now }) as ReactElement<DocumentProps>, `name-standard-procurement-${now.slice(0, 10)}.pdf`);
}

export async function renderCertificate(db: Db, code: string): Promise<Rendered> {
  const { state, certificate } = await verifyCertificateByCode(db, code, todayIso());
  if (!certificate) throw new NotFoundError(`Certificate ${code} was not found.`);
  const verifyUrl = `${publicBaseUrl()}/verify/${certificate.code}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, { margin: 0, width: 384, color: { dark: "#123A33", light: "#FFFFFF" } });
  return render(
    db,
    "certificate",
    { code: certificate.code },
    createElement(CertificateDocument, { cert: certificate, state, qrDataUrl, verifyUrl }) as ReactElement<DocumentProps>,
    `name-standard-certificate-${certificate.code}.pdf`,
  );
}
