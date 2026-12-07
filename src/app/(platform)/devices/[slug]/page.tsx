import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { CriteriaTrace, DimensionLedger } from "@/components/device/AssayLedger";
import { makerMark } from "@/components/device/bands";
import { EvidenceActions } from "@/components/device/EvidenceActions";
import { GradePath } from "@/components/device/GradePath";
import { HallmarkConsole, type CertificateFacts } from "@/components/device/HallmarkConsole";
import { RerunEvaluation } from "@/components/device/RerunEvaluation";
import { SpecimenTicket } from "@/components/device/SpecimenTicket";
import { ScoreScale } from "@/components/hallmark/ScoreScale";
import { AddToCompare } from "@/components/shell/CompareTray";
import { SPECIMEN_NOTICE } from "@/engine/certificate";
import { EVIDENCE_TYPE_LABEL, GRADE_LABEL } from "@/engine/labels";
import { bandRange, fmtDate } from "@/lib/format";
import type { Db } from "@/server/db/client";
import { certificates } from "@/server/db/schema";
import { gradeBands, pageDb } from "@/server/page-data";
import { todayIso } from "@/server/services/certificates";
import { getDevice, toCertificateView, type CertificateView, type EvidenceRow } from "@/server/services/devices";

const loadDevice = cache(async (slug: string) => getDevice(await pageDb(), slug));

/** The most recent certificate of any status, to explain a superseded or revoked one when none is active. */
async function latestCertificate(db: Db, deviceId: string): Promise<CertificateView | null> {
  const [row] = await db.select().from(certificates).where(eq(certificates.deviceId, deviceId)).orderBy(desc(certificates.createdAt)).limit(1);
  return row ? toCertificateView(row) : null;
}

const facts = (c: CertificateView | null): CertificateFacts | null =>
  c && { code: c.code, grade: c.grade, score: c.score, issuedAt: c.issuedAt, expiresAt: c.expiresAt, status: c.status, fingerprint: c.fingerprint };

export async function generateMetadata({ params }: PageProps<"/devices/[slug]">): Promise<Metadata> {
  const device = await loadDevice((await params).slug);
  return { title: device ? device.name : "Device not found" };
}

const STATUS_TEXT: Record<EvidenceRow["status"], string> = { submitted: "Submitted, not yet verified", pending: "Pending review", verified: "Verified", rejected: "Rejected" };
const VERIFIER: Record<NonNullable<EvidenceRow["verifiedBy"]>, string> = { manufacturer: "Verified by manufacturer", lab: "Verified by lab", name_standard: "Verified by Name Standard" };

function EvidenceDot({ status }: { status: EvidenceRow["status"] }) {
  if (status === "verified") return <span aria-hidden="true" className="metal-silver mt-[5px] size-3 rounded-full shadow-[0_0_0_1px_rgba(18,58,51,0.4)]" />;
  if (status === "rejected")
    return (
      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" className="mt-[5px]">
        <circle cx="6" cy="6" r="5.2" fill="none" stroke="#A85F33" strokeWidth="1.3" />
        <path d="M3.6 3.6 L8.4 8.4" stroke="#A85F33" strokeWidth="1.3" />
      </svg>
    );
  return <span aria-hidden="true" className="mt-[5px] size-3 rounded-full border-[1.5px] border-dashed border-copper" />;
}

async function DeviceContent({ params }: PageProps<"/devices/[slug]">) {
  const { slug } = await params;
  const db = await pageDb();
  const [device, { framework, bands }] = await Promise.all([loadDevice(slug), gradeBands(db)]);
  if (!device) notFound();

  const def = framework.definition;
  const e = device.evaluation;
  const last = device.certificate ? null : await latestCertificate(db, device.id);
  const lowestCertifiable = [...def.grades].reverse().find((g) => g.certifiable);
  const notCertifiableReason =
    e && !e.certifiable && lowestCertifiable ? `${GRADE_LABEL[e.awardedGrade]} is an assessment only; a certificate needs at least ${GRADE_LABEL[lowestCertifiable.key]}.` : null;

  return (
    <div className="grid gap-4">
      <nav aria-label="Breadcrumb" className="text-[13.5px] text-ink-3">
        <Link href="/devices" className="text-ink-2 no-underline hover:text-ink hover:underline">
          Devices
        </Link>
        <span aria-hidden="true" className="px-2">
          /
        </span>
        <span aria-current="page">{device.vendor}</span>
      </nav>

      <div className="grid items-start gap-4 min-[760px]:grid-cols-2 min-[760px]:gap-[22px] min-[1240px]:grid-cols-[330px_minmax(0,1fr)_498px]">
        {/* Specimen */}
        <section className="well max-[759px]:px-4" aria-labelledby="device-name">
          <p className="m-0 mb-3.5 font-engrave text-[21px] text-ink [text-shadow:0_1px_0_rgba(18,58,51,0.16)]">Specimen</p>
          <h1 id="device-name" className="mt-0.5 mb-1.5 text-[29px] leading-[1.12]">
            {device.name}
          </h1>
          <p className="mt-0 mb-[18px] text-[14px] text-ink-2">{device.soc}</p>
          <SpecimenTicket device={device} />

          <div id="evidence" className="scroll-mt-6">
            <h2 className="mb-2 text-[18px]">Evidence</h2>
            <ul aria-label="Evidence" className="m-0 list-none p-0">
              {device.evidence.map((x) => (
                <li key={x.id} className="grid grid-cols-[18px_minmax(0,1fr)] gap-2.5 border-t border-pewter py-2.5 first:border-t-0 first:pt-0.5">
                  <EvidenceDot status={x.status} />
                  <div>
                    <div className="text-[14px] text-ink">{EVIDENCE_TYPE_LABEL[x.type]}</div>
                    <div className={`text-[12.5px] ${x.status === "verified" ? "text-ink-3" : "text-copper"}`}>
                      {x.status === "verified" && x.verifiedBy ? VERIFIER[x.verifiedBy] : STATUS_TEXT[x.status]}
                      {x.issuer && <span className="text-ink-3"> · {x.issuer}</span>}
                      {x.demo && <span className="text-ink-3"> · demo evidence</span>}
                    </div>
                    {x.url && (
                      <a href={x.url} target="_blank" rel="noreferrer" className="text-[12.5px] text-ink-2 underline decoration-[rgba(18,58,51,0.4)] underline-offset-2 hover:text-ink">
                        Open the source document<span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    )}
                    <EvidenceActions id={x.id} label={EVIDENCE_TYPE_LABEL[x.type]} status={x.status} verifiedBy={x.verifiedBy} hasCertificate={device.certificate !== null} />
                  </div>
                </li>
              ))}
            </ul>
            {device.evidence.length === 0 && <p className="m-0 text-[13.5px] text-ink-2">No evidence is on file for this device yet.</p>}
          </div>

          <p className="mt-4 mb-0 text-[12.5px] leading-[1.45] text-ink-3">
            Assessed under {def.name} v{framework.version}
            {def.sample && " (sample criteria)"}
            {e && <>, evaluated {fmtDate(e.createdAt)}</>}. Framework checksum <span className="mono">{framework.checksum.slice(0, 10)}…</span>
          </p>
          <AddToCompare slug={device.slug} className="mt-3.5 w-full font-medium" />
        </section>

        {/* Assay reading */}
        <section className="well max-[759px]:px-4" aria-labelledby="reading-title">
          <h2 id="reading-title" className="mb-3.5 text-[21px]">
            Assay reading <small className="ml-2 font-text text-[13px] text-ink-3 [text-shadow:none]">The measured score</small>
          </h2>
          {e ? (
            <>
              <div className="mb-1.5 flex items-end gap-[22px] max-[759px]:flex-col max-[759px]:items-start max-[759px]:gap-2">
                <p className="m-0 flex-none font-engrave text-[92px] leading-[0.82] tracking-[-0.02em] whitespace-nowrap [text-shadow:0_-1px_0_rgba(18,58,51,0.19),0_1px_0_rgba(255,255,255,0.12)] min-[760px]:text-[112px]">
                  {e.total.toFixed(1)}
                  <span aria-hidden="true" className="ml-1.5 text-[30px] tracking-normal text-ink-3">
                    / 100
                  </span>
                  <span className="sr-only"> out of 100</span>
                </p>
                <p className="m-0 max-w-[240px] pb-2 text-[14px] text-ink-2 max-[759px]:max-w-none max-[759px]:pb-0">
                  Reads in the <b className="font-semibold text-ink">{GRADE_LABEL[e.scoreBand]} range</b> ({bandRange(bands, e.scoreBand)}). The score alone does not award a grade.
                </p>
              </div>
              <ScoreScale score={e.total} grades={bands} awarded={e.awardedGrade} />
              <DimensionLedger dimensions={e.dimensions} total={e.total} />
              {e.dataGaps.length > 0 && (
                <p className="mt-3 mb-0 text-[13px] text-ink-2">
                  <span className="text-copper">
                    {e.dataGaps.length} specification{e.dataGaps.length === 1 ? " is" : "s are"} not stated by the manufacturer
                  </span>{" "}
                  and score 0: {e.dimensions.flatMap((d) => d.criteria.filter((c) => c.status === "missing").map((c) => c.label)).join(", ")}.
                </p>
              )}
              <CriteriaTrace dimensions={e.dimensions} />
            </>
          ) : (
            <div className="grid justify-items-start gap-3">
              <p className="m-0 text-ink-2">This device has not been evaluated yet. Run the evaluation to score it against the {def.name}.</p>
              <RerunEvaluation slug={device.slug} label="Run evaluation" />
            </div>
          )}
        </section>

        {/* Hallmark */}
        <section id="hallmark" className="well scroll-mt-6 max-[759px]:px-4 min-[760px]:col-span-2 min-[1240px]:col-span-1" aria-labelledby="hallmark-title">
          <h2 id="hallmark-title" className="mb-1 text-[21px]">
            Hallmark <small className="ml-2 font-text text-[13px] text-ink-3 [text-shadow:none]">The awarded grade</small>
          </h2>
          {e ? (
            <HallmarkConsole
              key={e.id}
              slug={device.slug}
              grade={e.awardedGrade}
              certifiable={e.certifiable}
              notCertifiableReason={notCertifiableReason}
              maker={makerMark(device.vendor)}
              vendor={device.vendor}
              today={todayIso()}
              validityMonths={def.certificateValidityMonths}
              certificate={facts(device.certificate)}
              lastCertificate={facts(last)}
              specimenNotice={SPECIMEN_NOTICE}
            >
              <GradePath evaluation={e} framework={def} evidence={device.evidence} />
            </HallmarkConsole>
          ) : (
            <p className="mt-3 mb-0 text-ink-2">No grade yet. A grade is awarded when the device is evaluated.</p>
          )}
        </section>
      </div>
    </div>
  );
}

/** Streams the data-dependent content so navigation shows a placeholder immediately. */
export default function Page(props: PageProps<"/devices/[slug]">) {
  return (
    <Suspense fallback={<div className="well flex min-h-[40vh] items-center justify-center" role="status"><span className="text-ink-3">Reading the assay record…</span></div>}>
      <DeviceContent {...props} />
    </Suspense>
  );
}
