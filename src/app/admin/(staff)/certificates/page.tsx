import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EvidenceQueueActions } from "@/components/certify/EvidenceQueueActions";
import { listCertificateRegistry, listEvidenceQueue, type RegistryRow } from "@/components/certify/queries";
import { RevokeCertificate } from "@/components/certify/RevokeCertificate";
import { GradeMark, PassMark } from "@/components/hallmark/marks";
import { PageHeader, SampleNote, SectionTitle, Well } from "@/components/hallmark/ui";
import { STATE_COPY } from "@/components/verify/state";
import { EVIDENCE_TYPE_LABEL, GRADE_LABEL } from "@/engine/labels";
import { fmtDate, fmtScore } from "@/lib/format";
import { requireStaffPage } from "@/server/auth/page";
import { pageDb } from "@/server/page-data";

export const metadata: Metadata = { title: "Certificates" };

const STATUS_TEXT = { submitted: "Submitted", pending: "Pending review" } as const;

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

export default function CertificatesPage() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[22px]">
      <PageHeader title="Certificates" lead="Decide on submitted evidence and keep the register of issued certificates. Issuing happens on each device's page." />
      <Suspense
        fallback={
          <div className="well min-h-[420px]" role="status">
            <span className="text-ink-3">Reading the evidence queue and certificate register…</span>
          </div>
        }
      >
        <CertificatesContent />
      </Suspense>
    </div>
  );
}

async function CertificatesContent() {
  await requireStaffPage();
  const db = await pageDb();
  const [queue, registry] = await Promise.all([listEvidenceQueue(db), listCertificateRegistry(db)]);
  const groups = [...Map.groupBy(queue, (q) => q.deviceSlug).values()].map((items) => ({ slug: items[0].deviceSlug, name: items[0].deviceName, items }));

  return (
    <>
      <Well aria-labelledby="queue-title">
        <SectionTitle note={queue.length ? `${queue.length} item${queue.length === 1 ? "" : "s"} across ${groups.length} device${groups.length === 1 ? "" : "s"}` : undefined}>
          <span id="queue-title">Evidence queue</span>
        </SectionTitle>
        <p className="mt-0 mb-4 text-[13.5px] text-ink-2">Verifying or rejecting evidence re-grades the device at once. An active certificate is superseded only if the device&apos;s grade under the certificate&apos;s own criteria version changes.</p>
        {queue.length === 0 ? (
          <p className="m-0 text-[14.5px] text-ink-2">Nothing is waiting. New evidence appears here when it is submitted.</p>
        ) : (
          <ul className="m-0 list-none p-0">
            {groups.map((g) => (
              <li key={g.slug} className="border-t border-pewter py-3.5 first:border-t-0 first:pt-0">
                <Link href={`/admin/devices/${g.slug}`} className="font-engrave text-[17px] text-ink no-underline hover:underline">
                  {g.name}
                </Link>
                <ul className="m-0 mt-2 grid list-none gap-3 p-0">
                  {g.items.map((q) => {
                    const label = EVIDENCE_TYPE_LABEL[q.type];
                    return (
                      <li key={q.id} className="grid grid-cols-[14px_minmax(0,1fr)] gap-x-3 gap-y-2 min-[900px]:grid-cols-[14px_minmax(0,1fr)_auto] min-[900px]:items-center">
                        <span className="size-3 self-start rounded-full border-[1.5px] border-dashed border-copper max-[899px]:mt-[5px] min-[900px]:self-center" aria-hidden="true" />
                        <div className="min-w-0">
                          <span className="text-[14.5px] text-ink">{label}</span>
                          <p className="m-0 text-[12.5px] text-ink-3">
                            <span className="text-copper">{STATUS_TEXT[q.status]}</span>
                            {q.issuer && <> · {q.issuer}</>}
                            {q.demo && (
                              <>
                                {" "}
                                · <SampleNote>Demo evidence</SampleNote>
                              </>
                            )}
                          </p>
                        </div>
                        <div className="col-start-2 min-[900px]:col-start-3">
                          <EvidenceQueueActions id={q.id} deviceName={q.deviceName} evidenceLabel={label} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Well>

      <Well aria-labelledby="registry-title">
        <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="registry-title" className="text-[21px]">
            Certificate register
          </h2>
          <SampleNote>Specimens under sample criteria</SampleNote>
        </div>
        {registry.length === 0 ? (
          <p className="m-0 text-[14.5px] text-ink-2">No certificates have been issued yet. Open a device graded Standard or above and select Issue certificate.</p>
        ) : (
          <div className="-mx-1 overflow-x-auto px-1">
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
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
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
                      <Link href={`/admin/devices/${r.deviceSlug}`} className="no-underline hover:underline">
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
                    <td className="text-right">{r.status === "active" ? <RevokeCertificate code={r.code} deviceName={r.deviceName} /> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Well>
    </>
  );
}
