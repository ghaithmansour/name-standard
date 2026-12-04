import type { Metadata } from "next";
import { Suspense } from "react";
import { fmtDateTime } from "@/lib/format";
import { PageHeader, SectionTitle, Well } from "@/components/hallmark/ui";
import { CertificateGenerator, ComparisonGenerator, EvaluationGenerator, ProcurementGenerator, type DeviceOption } from "@/components/reports/Generators";
import { activeCertificateOptions, reportLogEntries, type ReportKind } from "@/components/reports/queries";
import { pageDb } from "@/server/page-data";
import { listProcurementRequests } from "@/server/services/analysis";
import { listDevices } from "@/server/services/devices";

const KIND_LABEL: Record<ReportKind, string> = {
  evaluation: "Evaluation",
  comparison: "Comparison",
  procurement: "Procurement",
  certificate: "Certificate",
};

export const metadata: Metadata = { title: "Reports" };

export default function ReportsPage() {
  return (
    <div className="grid gap-[22px]">
      <PageHeader
        title="Reports"
        lead="PDF documents generated from the live records. Each file is logged with the SHA-256 fingerprint of its bytes, so a copy can be checked against this log later."
      />
      <Suspense
        fallback={
          <div className="well flex min-h-[40vh] items-center justify-center" role="status">
            <span className="text-ink-3">Reading the report log…</span>
          </div>
        }
      >
        <ReportsContent />
      </Suspense>
    </div>
  );
}

async function ReportsContent() {
  const db = await pageDb();
  const [devices, analyses, certificates, log] = await Promise.all([listDevices(db), listProcurementRequests(db, 20), activeCertificateOptions(db), reportLogEntries(db, 20)]);
  const evaluated: DeviceOption[] = devices.flatMap((d) => (d.score !== null && d.awardedGrade ? [{ slug: d.slug, name: d.name, score: d.score, grade: d.awardedGrade }] : []));

  return (
    <div className="grid items-start gap-[22px] min-[1100px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Well aria-labelledby="generate-title" className="min-w-0">
          <SectionTitle note="each button downloads a PDF">
            <span id="generate-title">Generate a report</span>
          </SectionTitle>
          <EvaluationGenerator devices={evaluated} />
          <ComparisonGenerator devices={evaluated} />
          <ProcurementGenerator analyses={analyses} />
          <CertificateGenerator certificates={certificates.map((c) => ({ code: c.code, deviceName: c.deviceName, grade: c.grade }))} />
        </Well>

        <Well aria-labelledby="log-title" className="min-w-0">
          <SectionTitle note="newest first">
            <span id="log-title">Report log</span>
          </SectionTitle>
          {log.length === 0 ? (
            <p className="m-0 text-[14px] text-ink-2">No reports have been generated yet. Each PDF you download appears here with its fingerprint.</p>
          ) : (
            <table className="ledger" aria-labelledby="log-title">
              <thead>
                <tr>
                  <th scope="col">Report</th>
                  <th scope="col" className="whitespace-nowrap">
                    Generated
                  </th>
                  <th scope="col">SHA-256</th>
                </tr>
              </thead>
              <tbody>
                {log.map((r) => (
                  <tr key={r.id}>
                    <td className="align-top">
                      <span className="block text-[12.5px] text-ink-3">{KIND_LABEL[r.kind]}</span>
                      <span className="text-[14px] text-ink">{r.subject}</span>
                    </td>
                    <td className="align-top text-[13px] whitespace-nowrap text-ink-2">{fmtDateTime(r.createdAt, { seconds: true })}</td>
                    <td className="pr-0! align-top">
                      <span className="mono text-ink-2" title={r.sha256}>
                        {r.sha256.slice(0, 12)}…
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-4 mb-0 text-[13px] text-ink-3">
            Reports are drawn fresh each time, so downloading the same subject twice gives a new file with a new fingerprint. Grades, recommendations and certificates in these reports use sample criteria.
          </p>
        </Well>
    </div>
  );
}
