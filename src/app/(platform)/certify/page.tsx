import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { GRADE_LABEL } from "@/engine/labels";
import { fmtDate, fmtScore } from "@/lib/format";
import { GradeMark, PassMark } from "@/components/hallmark/marks";
import { PageHeader, SampleNote, SectionTitle, Well } from "@/components/hallmark/ui";
import { listCertificateRegistry, type RegistryRow } from "@/components/certify/queries";
import { STATE_COPY } from "@/components/verify/state";
import { VerifyCodeForm } from "@/components/verify/VerifyCodeForm";
import { pageDb } from "@/server/page-data";

export const metadata: Metadata = { title: "Certify" };

function StateCell({ row }: { row: RegistryRow }) {
  const copy = STATE_COPY[row.state];
  const tone = copy.tone === "good" ? "text-ink" : copy.tone === "alert" ? "text-copper" : "text-ink-3";
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap ${tone}`}>
      {copy.tone === "good" && <PassMark passed />}
      {copy.tone === "alert" && <PassMark passed={false} />}
      {copy.label}
    </span>
  );
}

const LEAD = "Check any certificate exactly as the public does, and see the register of certificates issued.";

export default function CertifyPage() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[22px]">
      <PageHeader title="Certify" lead={LEAD} />
      <Suspense
        fallback={
          <div className="well min-h-[360px]" role="status">
            <span className="text-ink-3">Reading the certificate register…</span>
          </div>
        }
      >
        <CertifyContent />
      </Suspense>
    </div>
  );
}

async function CertifyContent() {
  const db = await pageDb();
  const registry = await listCertificateRegistry(db);
  const activeCount = registry.filter((r) => r.state === "valid").length;

  return (
    <>
      <Well aria-labelledby="verify-title">
        <SectionTitle>
          <span id="verify-title">Verify by code</span>
        </SectionTitle>
        <p className="mt-0 mb-4 text-[13.5px] text-ink-2">Opens the public verification page, the same one a QR scan of a certificate leads to.</p>
        <VerifyCodeForm hint="Letters can be typed in either case." />
        <dl className="m-0 mt-5 grid grid-cols-2 gap-3 border-t border-pewter pt-4">
          <div>
            <dt className="text-[12.5px] text-ink-3">Valid certificates</dt>
            <dd className="m-0 font-engrave text-[34px] leading-none">{activeCount}</dd>
          </div>
          <div>
            <dt className="text-[12.5px] text-ink-3">In the register</dt>
            <dd className="m-0 font-engrave text-[34px] leading-none">{registry.length}</dd>
          </div>
        </dl>
      </Well>

      <Well aria-labelledby="registry-title">
        <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="registry-title" className="text-[21px]">
            Certificate register
          </h2>
          <SampleNote>Specimens under sample criteria</SampleNote>
        </div>
        {registry.length === 0 ? (
          <p className="m-0 text-[14.5px] text-ink-2">
            No certificates have been issued yet. Staff issue them from the admin once a device is graded Standard or above.
          </p>
        ) : (
          <>
            <ul className="m-0 list-none p-0 min-[760px]:hidden">
              {registry.map((r) => (
                <li key={r.code} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 border-t border-pewter py-3 first:border-t-0 first:pt-0">
                  <GradeMark grade={r.grade} size="md" />
                  <div className="min-w-0">
                    <Link href={`/verify/${r.code}`} className="mono text-[13px] text-ink no-underline hover:underline">
                      {r.code}
                    </Link>
                    <Link href={`/devices/${r.deviceSlug}`} className="block text-[14.5px] text-ink no-underline hover:underline">
                      {r.deviceName}
                    </Link>
                    <p className="m-0 mt-0.5 text-[12.5px] text-ink-3">
                      {GRADE_LABEL[r.grade]}, score {fmtScore(r.score)} · issued {fmtDate(r.issuedAt)} · expires {fmtDate(r.expiresAt)}
                    </p>
                  </div>
                  <div className="col-start-2 flex items-center justify-between gap-3">
                    <StateCell row={r} />
                   
                  </div>
                </li>
              ))}
            </ul>
            <div className="-mx-1 overflow-x-auto px-1 max-[759px]:hidden">
              <table className="ledger min-w-[700px]">
                <thead>
                  <tr>
                    <th scope="col">Code</th>
                    <th scope="col">Device</th>
                    <th scope="col">Grade</th>
                    <th scope="col" className="pr-8! text-right!">
                      Score
                    </th>
                    <th scope="col">Issued</th>
                    <th scope="col">Expires</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {registry.map((r) => (
                    <tr key={r.code}>
                      <td>
                        <Link href={`/verify/${r.code}`} className="mono text-[13px] text-ink no-underline hover:underline" aria-label={`Open the public page for ${r.code}`}>
                          {r.code}
                        </Link>
                      </td>
                      <td>
                        <Link href={`/devices/${r.deviceSlug}`} className="no-underline hover:underline">
                          {r.deviceName}
                        </Link>
                      </td>
                      <td>
                        <span className="inline-flex items-center gap-2 whitespace-nowrap">
                          <GradeMark grade={r.grade} size="sm" />
                          {GRADE_LABEL[r.grade]}
                        </span>
                      </td>
                      <td className="num pr-8!">{fmtScore(r.score)}</td>
                      <td className="whitespace-nowrap">{fmtDate(r.issuedAt)}</td>
                      <td className="whitespace-nowrap">{fmtDate(r.expiresAt)}</td>
                      <td>
                        <StateCell row={r} />
                      </td>
                                          </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Well>
    </>
  );
}
