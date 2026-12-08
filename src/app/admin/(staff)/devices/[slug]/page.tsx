import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AddEvidenceForm } from "@/components/admin/AddEvidenceForm";
import { ArchiveDevice } from "@/components/admin/ArchiveDevice";
import { certificateFacts, latestCertificate } from "@/components/admin/queries";
import { DimensionLedger } from "@/components/device/AssayLedger";
import { makerMark } from "@/components/device/bands";
import { EvidenceActions } from "@/components/device/EvidenceActions";
import { GradePath } from "@/components/device/GradePath";
import { HallmarkConsole } from "@/components/device/HallmarkConsole";
import { PageHeader, SampleNote, SectionTitle, Well } from "@/components/hallmark/ui";
import { SPECIMEN_NOTICE } from "@/engine/certificate";
import { EVIDENCE_TYPE_LABEL, GRADE_LABEL } from "@/engine/labels";
import { fmtDate } from "@/lib/format";
import { requireStaffPage } from "@/server/auth/page";
import { gradeBands, pageDb } from "@/server/page-data";
import { todayIso } from "@/server/services/certificates";
import { getDevice, type EvidenceRow } from "@/server/services/devices";

export const metadata: Metadata = { title: "Device" };

const STATUS_TEXT: Record<EvidenceRow["status"], string> = { submitted: "Submitted, not yet verified", pending: "Pending review", verified: "Verified", rejected: "Rejected" };
const VERIFIER: Record<NonNullable<EvidenceRow["verifiedBy"]>, string> = { manufacturer: "Verified by manufacturer", lab: "Verified by lab", name_standard: "Verified by Name Standard" };

export default function AdminDevicePage(props: PageProps<"/admin/devices/[slug]">) {
  return (
    <Suspense
      fallback={
        <div className="well flex min-h-[40vh] items-center justify-center" role="status">
          <span className="text-ink-3">Reading the device record…</span>
        </div>
      }
    >
      <AdminDeviceContent {...props} />
    </Suspense>
  );
}

async function AdminDeviceContent({ params }: PageProps<"/admin/devices/[slug]">) {
  await requireStaffPage();
  const { slug } = await params;
  const db = await pageDb();
  const [device, { framework }] = await Promise.all([getDevice(db, slug), gradeBands(db)]);
  if (!device) notFound();

  const def = framework.definition;
  const e = device.evaluation;
  const last = device.certificate ? null : await latestCertificate(db, device.id);
  const lowestCertifiable = [...def.grades].reverse().find((g) => g.certifiable);
  const notCertifiableReason =
    e && !e.certifiable && lowestCertifiable ? `${GRADE_LABEL[e.awardedGrade]} is an assessment only; a certificate needs at least ${GRADE_LABEL[lowestCertifiable.key]}.` : null;
  const archived = device.archivedAt !== null;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[22px]">
      <PageHeader
        title={device.name}
        lead={
          <>
            {device.vendor}
            {archived && (
              <>
                {" "}
                <SampleNote>Archived</SampleNote>
              </>
            )}
          </>
        }
        actions={
          <div className="flex flex-wrap gap-2.5">
            <Link href={`/devices/${device.slug}`} className="btn btn-line">
              View public page
            </Link>
            <Link href={`/admin/devices/${device.slug}/edit`} className="btn btn-line">
              Edit
            </Link>
            <ArchiveDevice slug={device.slug} name={device.name} archived={archived} />
          </div>
        }
      />

      <div className="grid items-start gap-[22px] min-[1100px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Well aria-labelledby="hallmark-title">
          <SectionTitle>
            <span id="hallmark-title">Hallmark</span>
          </SectionTitle>
          {e ? (
            <HallmarkConsole
              key={e.id}
              mode="staff"
              slug={device.slug}
              grade={e.awardedGrade}
              evaluationFramework={`${e.frameworkCode} ${e.frameworkVersion}`}
              certifiable={e.certifiable}
              notCertifiableReason={notCertifiableReason}
              maker={makerMark(device.vendor)}
              vendor={device.vendor}
              today={todayIso()}
              validityMonths={def.certificateValidityMonths}
              certificate={certificateFacts(device.certificate)}
              lastCertificate={certificateFacts(last)}
              specimenNotice={SPECIMEN_NOTICE}
            >
              <GradePath evaluation={e} framework={def} evidence={device.evidence} />
            </HallmarkConsole>
          ) : (
            <p className="m-0 text-ink-2">This device has not been evaluated yet. Re-run the evaluation once it has evidence on file.</p>
          )}
        </Well>

        <Well aria-labelledby="evidence-title">
          <SectionTitle>
            <span id="evidence-title">Evidence</span>
          </SectionTitle>
          <ul aria-label="Evidence" className="m-0 mb-4 list-none p-0">
            {device.evidence.map((x) => (
              <li key={x.id} className="border-t border-pewter py-2.5 first:border-t-0 first:pt-0.5">
                <div className="text-[14px] text-ink">{EVIDENCE_TYPE_LABEL[x.type]}</div>
                {x.title && <div className="text-[13px] text-ink-2">{x.title}</div>}
                <div className={`text-[12.5px] ${x.status === "verified" ? "text-ink-3" : "text-copper"}`}>
                  {x.status === "verified" && x.verifiedBy ? VERIFIER[x.verifiedBy] : STATUS_TEXT[x.status]}
                  {x.verifiedAt && <span className="text-ink-3"> · {fmtDate(x.verifiedAt)}</span>}
                  {x.issuer && <span className="text-ink-3"> · {x.issuer}</span>}
                  {x.demo && <span className="text-ink-3"> · demo evidence</span>}
                </div>
                {x.url && (
                  <a href={x.url} target="_blank" rel="noreferrer" className="text-[12.5px] text-ink-2 underline decoration-[rgba(18,58,51,0.4)] underline-offset-2 hover:text-ink">
                    Open the source document<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                )}
                <EvidenceActions id={x.id} label={EVIDENCE_TYPE_LABEL[x.type]} status={x.status} verifiedBy={x.verifiedBy} hasCertificate={device.certificate !== null} />
              </li>
            ))}
          </ul>
          {device.evidence.length === 0 && <p className="mt-0 mb-4 text-[13.5px] text-ink-2">No evidence is on file for this device yet.</p>}
          <AddEvidenceForm slug={device.slug} />
        </Well>
      </div>

      {e && (
        <Well aria-labelledby="breakdown-title">
          <SectionTitle note={`Score ${e.total.toFixed(1)} / 100 · ${e.frameworkCode} ${e.frameworkVersion}`}>
            <span id="breakdown-title">Latest score breakdown</span>
          </SectionTitle>
          <DimensionLedger dimensions={e.dimensions} total={e.total} />
        </Well>
      )}
    </div>
  );
}
