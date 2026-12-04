import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { fingerprint, normalizeCode, SPECIMEN_NOTICE } from "@/engine/certificate";
import { GRADE_LABEL } from "@/engine/labels";
import { fmtDate, fmtScore } from "@/lib/format";
import { GradeMark } from "@/components/hallmark/marks";
import { Checking } from "@/components/verify/Checking";
import { StateSeal } from "@/components/verify/StateSeal";
import { STATE_COPY } from "@/components/verify/state";
import { VerifyCodeForm } from "@/components/verify/VerifyCodeForm";
import { pageDb } from "@/server/page-data";
import { getCertificateHistory, todayIso, verifyCertificateByCode } from "@/server/services/certificates";

export const metadata: Metadata = { title: "Certificate" };

const EVENT_LABEL = { issued: "Issued", superseded: "Superseded", revoked: "Revoked" } as const;
const CODE_PATTERN = /NS-\d{4}-\d{4}-[0-9A-F]{4}/;
const stamp = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

function decode(raw: string) {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export default function CertificatePage({ params }: PageProps<"/verify/[code]">) {
  return (
    <Suspense fallback={<Checking />}>
      <CertificateRecord params={params} />
    </Suspense>
  );
}

async function CertificateRecord({ params }: { params: PageProps<"/verify/[code]">["params"] }) {
  const db = await pageDb();
  const code = normalizeCode(decode((await params).code)).slice(0, 60);
  const { state, certificate: cert, device } = await verifyCertificateByCode(db, code);
  const history = cert ? await getCertificateHistory(db, cert.code) : [];
  const copy = STATE_COPY[state];

  const lookups = history.filter((e) => e.kind === "verified_lookup");
  const events = history.filter((e): e is typeof e & { kind: keyof typeof EVENT_LABEL } => e.kind !== "verified_lookup").reverse();
  const recomputed = cert ? fingerprint(cert.payload) : null;
  const sealMatches = cert !== null && recomputed === cert.fingerprint;
  const expired = cert !== null && todayIso() > cert.expiresAt;

  return (
    <article className="grid grid-cols-[minmax(0,1fr)] gap-8">
      <header className="grid grid-cols-[minmax(0,1fr)] justify-items-center gap-5 text-center min-[760px]:grid-cols-[auto_minmax(0,1fr)] min-[760px]:items-center min-[760px]:justify-items-start min-[760px]:gap-9 min-[760px]:text-left">
        <div className="max-[759px]:hidden">
          <StateSeal idPrefix="seal-wide" state={state} grade={cert?.grade ?? null} size={188} />
        </div>
        <div className="min-[760px]:hidden">
          <StateSeal idPrefix="seal-phone" state={state} grade={cert?.grade ?? null} size={150} />
        </div>
        <div className="min-w-0">
          <p className="m-0 mb-1.5 text-[13.5px] text-ink-3">
            Certificate <span className="mono text-[13px] tracking-[0.04em] text-ink-2 [overflow-wrap:anywhere]">{code || "—"}</span>
          </p>
          <h1 className={`text-[32px] leading-[1.08] min-[760px]:text-[42px] ${copy.tone === "alert" ? "text-[#f0c3a5]" : ""}`}>{copy.headline}</h1>
          <p className="mx-auto mt-2.5 mb-0 max-w-[58ch] text-[15.5px] text-ink-2 min-[760px]:mx-0">{copy.body}</p>
          {cert && device && (
            <p className="mt-3 mb-0 text-[14px] text-ink">
              {device.name} · {GRADE_LABEL[cert.grade]}, score {fmtScore(cert.score)}
            </p>
          )}
        </div>
      </header>

      {!cert ? (
        <section className="well mx-auto w-full max-w-[640px]" aria-labelledby="retry-title">
          <h2 id="retry-title" className="mb-3 text-[21px]">
            Try another code
          </h2>
          <VerifyCodeForm defaultValue={code} hint="The code is printed beside the QR code, for example NS-2026-1204-D60C." />
        </section>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] min-[900px]:gap-8">
          <div className="grid gap-5">
            <section
              aria-labelledby="facts-title"
              className="ticket relative ml-2 px-5 pt-4 pb-3 min-[480px]:ml-3 min-[480px]:px-6 min-[480px]:pl-8"
              style={{ backgroundPosition: "0 16px" }}
            >
              <span
                aria-hidden="true"
                className="absolute top-5 -left-[9px] size-[15px] rounded-full bg-velvet shadow-[inset_0_1px_2px_rgba(0,0,0,0.7),0_0_0_3px_#c9ccc8,0_0_0_4px_#9ea29e]"
              />
              <h2 id="facts-title" className="m-0 font-engrave text-[13px] leading-[27px] text-[#5f6762] [text-shadow:none]">
                Certificate facts, read from the sealed record
              </h2>
              {state === "tampered" && (
                <p className="m-0 rounded-[3px] bg-[#f3dccb] px-2 text-[12.5px] leading-[27px] text-[#7a3d17]">
                  These are the details as stored. They no longer match the seal, so they may have been altered.
                </p>
              )}
              <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 text-[14px] leading-[27px]">
                <dt className="text-[#59625c]">Code</dt>
                <dd className="m-0 text-right font-semibold [overflow-wrap:anywhere]">
                  <span className="mono text-[13px]">{cert.code}</span>
                </dd>
                <dt className="text-[#59625c]">Device</dt>
                <dd className="m-0 text-right font-semibold">{cert.payload.deviceName}</dd>
                <dt className="text-[#59625c]">Grade</dt>
                <dd className="m-0 flex items-center justify-end gap-2 font-semibold">
                  <GradeMark grade={cert.grade} size="sm" />
                  {GRADE_LABEL[cert.grade]}
                </dd>
                <dt className="text-[#59625c]">Score</dt>
                <dd className="m-0 text-right font-semibold tabular-nums">{fmtScore(cert.score)} / 100</dd>
                <dt className="text-[#59625c]">Issued</dt>
                <dd className="m-0 text-right font-semibold">{fmtDate(cert.issuedAt)}</dd>
                <dt className="text-[#59625c]">{expired ? "Expired on" : "Valid until"}</dt>
                <dd className="m-0 text-right font-semibold">{fmtDate(cert.expiresAt)}</dd>
                <dt className="text-[#59625c]">Framework</dt>
                <dd className="m-0 text-right font-semibold">
                  {cert.payload.frameworkCode} {cert.payload.frameworkVersion}
                </dd>
                <dt className="text-[#59625c]">Status</dt>
                <dd className={`m-0 text-right font-semibold ${copy.tone === "alert" ? "text-[#8a4318]" : ""}`}>{copy.label}</dd>
              </dl>
            </section>

            <div className="flex flex-wrap gap-2.5">
              <a href={`/api/v1/reports/certificate?code=${encodeURIComponent(cert.code)}`} className="btn btn-plate max-[480px]:w-full" download>
                Download the certificate PDF
              </a>
              {device && (
                <Link href={`/devices/${device.slug}`} className="btn btn-line max-[480px]:w-full">
                  See the full evaluation
                </Link>
              )}
            </div>

            <p className="m-0 rounded-[6px] px-4 py-3 text-[13.5px] leading-relaxed text-ink-2 shadow-[inset_0_0_0_1px_rgba(206,216,211,0.3)]">{SPECIMEN_NOTICE}</p>
          </div>

          <div className="grid gap-5">
            <section className="well" aria-labelledby="seal-title">
              <h2 id="seal-title" className="mb-2 text-[21px]">
                Fingerprint
              </h2>
              <p className="m-0 text-[14px] text-ink-2">
                {sealMatches && state !== "tampered"
                  ? "The fingerprint was recomputed from the sealed record when this page loaded, and it matches the one sealed at issue."
                  : sealMatches
                    ? "The fingerprint was recomputed from the sealed record and matches, but the stored copy of its details disagrees with the sealed record, so the record has been altered."
                    : "The fingerprint was recomputed from the stored record when this page loaded, and it does not match the one sealed at issue."}
              </p>
              <dl className="m-0 mt-3 grid gap-2 text-[13px]">
                <div>
                  <dt className="text-ink-3">Sealed at issue (SHA-256)</dt>
                  <dd className="mono m-0 mt-0.5 text-ink [overflow-wrap:anywhere]">{cert.fingerprint}</dd>
                </div>
                {!sealMatches && recomputed && (
                  <div>
                    <dt className="text-copper">Recomputed now</dt>
                    <dd className="mono m-0 mt-0.5 text-copper [overflow-wrap:anywhere]">{recomputed}</dd>
                  </div>
                )}
              </dl>
            </section>

            <section className="well" aria-labelledby="history-title">
              <h2 id="history-title" className="mb-3 text-[21px]">
                History
              </h2>
              <ol className="relative m-0 grid list-none gap-4 p-0 before:absolute before:top-2 before:bottom-2 before:left-[5px] before:w-px before:bg-pewter">
                {events.map((e, i) => {
                  const other = e.detail?.match(CODE_PATTERN)?.[0];
                  const dot =
                    e.kind === "revoked"
                      ? "border-[1.5px] border-copper bg-velvet-deep"
                      : e.kind === "superseded"
                        ? "metal-standard"
                        : "metal-silver shadow-[0_1px_1px_rgba(0,0,0,0.5)]";
                  return (
                    <li key={`${e.kind}-${i}`} className="relative grid grid-cols-[11px_minmax(0,1fr)] gap-3">
                      <span className={`relative mt-[5px] size-[11px] rounded-full ${dot}`} aria-hidden="true" />
                      <div className="min-w-0">
                        <p className={`m-0 text-[14.5px] ${e.kind === "revoked" ? "text-copper" : "text-ink"}`}>
                          {EVENT_LABEL[e.kind]} <span className="text-[12.5px] text-ink-3">{stamp(e.at)} UTC</span>
                        </p>
                        {e.detail && (
                          <p className="m-0 text-[13.5px] text-ink-2">
                            {e.kind === "revoked" && "Reason: "}
                            {other ? (
                              <>
                                {e.detail.replace(other, "")}
                                <Link href={`/verify/${other}`} className="mono text-ink">
                                  {other}
                                </Link>
                              </>
                            ) : (
                              e.detail
                            )}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
              {lookups.length > 0 && (
                <p className="mt-4 mb-0 border-t border-pewter pt-3 text-[13px] text-ink-3">
                  Checked {lookups.length === 1 ? "once" : `${lookups.length} times`} through this page, most recently {stamp(lookups[0].at)} UTC.
                </p>
              )}
            </section>
          </div>
        </div>
      )}
    </article>
  );
}
