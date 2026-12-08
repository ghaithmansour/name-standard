"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { SYMBOL } from "@/components/hallmark/marks";
import { notify } from "@/components/shell/Notices";
import { GRADE_LABEL } from "@/engine/labels";
import type { GradeKey } from "@/engine/types";
import { apiFetch, ApiClientError } from "@/lib/client/api";
import { fmtDate } from "@/lib/format";
import { HallmarkStrip, type StripState } from "./HallmarkStrip";

export interface CertificateFacts {
  code: string;
  grade: GradeKey;
  score: number;
  issuedAt: string;
  expiresAt: string;
  status: "active" | "superseded" | "revoked";
  fingerprint: string;
  /** The framework version the certificate was judged under, e.g. "NSF 1.0". */
  framework: string;
}

interface ReplaceDetails {
  code: string;
}

const isReplaceDetails = (d: unknown): d is ReplaceDetails => typeof d === "object" && d !== null && typeof (d as ReplaceDetails).code === "string";

interface EvaluationReply {
  evaluation: { awardedGrade: GradeKey; total: number };
  previousGrade: GradeKey | null;
  gradeChanged: boolean;
}

const failure = (e: unknown, what: string) => (e instanceof ApiClientError ? e.message : `${what} did not complete. Check your connection and try again.`);

/**
 * The Hallmark column's working parts: the strip, the certificate panel and the actions.
 * Issuing a certificate strikes the grade into the strip (punch drop, recoil, flash) unless the
 * visitor prefers reduced motion. Keyed by evaluation on the page, so a re-grade resets it.
 * In "public" mode the actions are absent; only the download links remain.
 */
export function HallmarkConsole({
  mode,
  slug,
  grade,
  evaluationFramework,
  certifiable,
  notCertifiableReason,
  maker,
  vendor,
  today,
  validityMonths,
  certificate,
  lastCertificate,
  specimenNotice,
  children,
}: {
  mode: "public" | "staff";
  slug: string;
  grade: GradeKey;
  evaluationFramework: string;
  certifiable: boolean;
  notCertifiableReason: string | null;
  maker: string;
  vendor: string;
  today: string;
  validityMonths: number;
  certificate: CertificateFacts | null;
  lastCertificate: CertificateFacts | null;
  specimenNotice: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState<"issue" | "rerun" | null>(null);
  const [issued, setIssued] = useState<CertificateFacts | null>(null);
  const [animating, setAnimating] = useState(false);
  const [replacing, setReplacing] = useState<{ message: string; code: string } | null>(null);
  const stripRef = useRef<SVGSVGElement>(null);
  const struckRef = useRef<SVGGElement>(null);
  const flashRef = useRef<SVGCircleElement>(null);
  const punchRef = useRef<HTMLDivElement>(null);

  const cert = certificate ?? issued;
  const expired = cert ? cert.expiresAt < today : false;
  const valid = cert !== null && cert.status === "active" && !expired;
  const olderVersion = valid && cert.framework !== evaluationFramework;
  const staff = mode === "staff";
  const shown = cert ?? lastCertificate;
  const state: StripState = !certifiable ? "assessment" : valid ? "struck" : "ready";
  const year = Number((valid && cert ? cert.issuedAt : today).slice(0, 4));

  async function strike(next: CertificateFacts) {
    const punch = punchRef.current;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !punch || typeof punch.animate !== "function") {
      setIssued(next);
      return;
    }
    setAnimating(true);
    // Punch drops onto the grade slot.
    await punch.animate([{ transform: "translateY(0)" }, { transform: "translateY(11px)" }], { duration: 140, easing: "cubic-bezier(.6,0,1,.6)", fill: "forwards" }).finished;
    // Impact: the mark appears, the strip recoils and the slot flashes.
    flushSync(() => setIssued(next));
    stripRef.current?.animate([{ transform: "translateY(0)" }, { transform: "translateY(2.5px)", offset: 0.35 }, { transform: "translateY(0)" }], { duration: 220, easing: "ease-out" });
    flashRef.current?.animate([{ opacity: 0.9, transform: "scale(.3)" }, { opacity: 0, transform: "scale(1.9)" }], { duration: 500, easing: "ease-out" });
    struckRef.current?.animate([{ opacity: 0, transform: "scale(1.06)" }, { opacity: 1, transform: "scale(1)" }], { duration: 300, easing: "ease-out" });
    // The punch lifts away.
    await punch.animate([{ transform: "translateY(11px)", opacity: 1 }, { transform: "translateY(-14px)", opacity: 0 }], { duration: 400, delay: 150, easing: "ease-out", fill: "forwards" }).finished;
    setAnimating(false);
  }

  async function issue(replace?: string) {
    setBusy("issue");
    try {
      const next = await apiFetch<CertificateFacts>("/api/v1/certificates", { method: "POST", body: JSON.stringify(replace ? { slug, replace } : { slug }) });
      setReplacing(null);
      await strike(next);
      notify(`${GRADE_LABEL[next.grade]} certificate ${next.code} issued.`);
      startTransition(() => router.refresh());
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 409 && e.code === "confirm_replace" && isReplaceDetails(e.details)) {
        setReplacing({ message: e.message, code: e.details.code });
      } else {
        setReplacing(null);
        notify(failure(e, "Issuing the certificate"), "warn");
      }
    } finally {
      setBusy(null);
    }
  }

  async function rerun() {
    setBusy("rerun");
    try {
      const r = await apiFetch<EvaluationReply>("/api/v1/evaluations", { method: "POST", body: JSON.stringify({ slug }) });
      const now = GRADE_LABEL[r.evaluation.awardedGrade];
      notify(
        r.gradeChanged && r.previousGrade
          ? `Re-graded ${GRADE_LABEL[r.previousGrade]} → ${now}.${valid ? " The previous certificate is now superseded." : ""}`
          : `Evaluation re-run: score ${r.evaluation.total.toFixed(1)}, ${now}. Nothing changed.`,
      );
      startTransition(() => router.refresh());
    } catch (e) {
      notify(failure(e, "The evaluation"), "warn");
    } finally {
      setBusy(null);
    }
  }

  const statusText = !shown
    ? certifiable
      ? "Not issued"
      : "Not available"
    : shown.status === "revoked"
      ? "Revoked"
      : shown.status === "superseded"
        ? "Superseded"
        : expired
          ? "Expired"
          : "Active";
  const lapsed = shown !== null && statusText !== "Active";

  return (
    <div className="grid gap-x-10 min-[760px]:max-[1239px]:grid-cols-2">
      <div>
        <div className={`relative ${certifiable && (state === "ready" || issued !== null) ? "pt-[58px]" : "pt-4"}`}>
          {certifiable && (state === "ready" || animating) && (
            <div ref={punchRef} aria-hidden="true" className="absolute top-0 h-14 w-[50px]" style={{ left: "calc(60.35% - 25px)" }}>
              <div
                className="absolute inset-x-[9px] top-0 h-9 rounded-t-[3px]"
                style={{ background: "repeating-linear-gradient(90deg,rgba(255,255,255,.08) 0 1px,transparent 1px 3px),linear-gradient(90deg,#4b545c,#b9c1c8 35%,#6e7780 70%,#3f474e)" }}
              >
                <span className="absolute top-[9px] left-1/2 -translate-x-1/2 font-punch text-[13px] text-[#1d2328] opacity-70">{SYMBOL[grade]}</span>
              </div>
              <div
                className="absolute inset-x-0 top-[34px] h-[22px]"
                style={{ clipPath: "polygon(9% 0,91% 0,100% 100%,0 100%)", background: "linear-gradient(90deg,#4b545c,#c9d0d6 38%,#79828a 70%,#41494f)" }}
              />
            </div>
          )}
          <HallmarkStrip grade={valid && cert ? cert.grade : grade} maker={maker} vendor={vendor} year={year} state={state} stripRef={stripRef} struckRef={struckRef} flashRef={flashRef} />
        </div>
        {olderVersion && cert && (
          <p className="mt-3 mb-0 text-[13px] text-ink-2" data-testid="cross-version">
            Certified {GRADE_LABEL[cert.grade]} under {cert.framework} · scores {GRADE_LABEL[grade]} under {evaluationFramework}
          </p>
        )}
        {children}
      </div>

      <div>
        <dl className="mt-4 mb-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-md bg-velvet/5 px-3.5 py-3 text-[13px] shadow-[inset_0_1px_3px_rgba(18,58,51,0.18)] min-[440px]:grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)]">
          <dt className="text-ink-3">Certificate</dt>
          <dd className={`m-0 ${lapsed ? "text-copper" : "text-ink"}`} data-testid="certificate-status">
            {statusText}
          </dd>
          <dt className="text-ink-3">Code</dt>
          <dd className="m-0">
            {shown ? (
              <span className="mono text-ink" data-testid="certificate-code">
                {shown.code}
              </span>
            ) : (
              <span className="text-ink-3">{certifiable ? "Assigned on issue" : "None"}</span>
            )}
          </dd>
          <dt className="text-ink-3">Issued</dt>
          <dd className="m-0 tabular-nums">{shown ? fmtDate(shown.issuedAt) : "—"}</dd>
          <dt className="text-ink-3">{shown ? "Valid until" : "Valid for"}</dt>
          <dd className="m-0 tabular-nums">{shown ? fmtDate(shown.expiresAt) : certifiable ? `${validityMonths} months` : "—"}</dd>
          <dt className="text-ink-3">Fingerprint</dt>
          <dd className="m-0 min-[440px]:col-span-3">
            {shown ? (
              <span className="mono" title={shown.fingerprint}>
                sha256 {shown.fingerprint.slice(0, 8)}…{shown.fingerprint.slice(-6)}
              </span>
            ) : (
              <span className="text-ink-3">{certifiable ? "Sealed when the certificate is issued" : "—"}</span>
            )}
          </dd>
        </dl>

        {shown && (
          <p className="mt-0 mb-3 flex flex-wrap gap-x-5 gap-y-1 text-[13.5px]">
            <a href={`/verify/${shown.code}`} className="underline decoration-[rgba(18,58,51,0.45)] underline-offset-[3px] hover:decoration-ink">
              Check it publicly
            </a>
            <a href={`/api/v1/reports/certificate?code=${encodeURIComponent(shown.code)}`} download className="underline decoration-[rgba(18,58,51,0.45)] underline-offset-[3px] hover:decoration-ink">
              Certificate PDF
            </a>
          </p>
        )}
        {lapsed && certifiable && (
          <p className="mt-0 mb-3 text-[13px] text-copper">
            This certificate no longer stands for the device.{staff && ` Issue a new one for its current ${GRADE_LABEL[grade]} grade.`}
          </p>
        )}

        <div className="flex flex-wrap gap-2.5 max-[559px]:*:flex-[1_1_100%]">
          {valid && (
            <a href={`/api/v1/reports/certificate?code=${encodeURIComponent(cert!.code)}`} download className="btn btn-plate">
              Download certificate PDF
            </a>
          )}
          {staff && (!valid || olderVersion) && (
            <button type="button" className={`btn ${valid ? "btn-line" : "btn-plate"}`} onClick={() => issue()} disabled={!certifiable || busy !== null} aria-describedby={!certifiable ? "issue-reason" : undefined}>
              {busy === "issue" ? "Issuing…" : "Issue certificate"}
            </button>
          )}
          <a href={`/api/v1/reports/evaluation?slug=${encodeURIComponent(slug)}`} download className="btn btn-line">
            Download evaluation PDF
          </a>
          {staff && (
            <button type="button" className="btn btn-line" onClick={rerun} disabled={busy !== null}>
              {busy === "rerun" ? "Re-running…" : "Re-run evaluation"}
            </button>
          )}
        </div>
        {!certifiable && notCertifiableReason && (
          <p id="issue-reason" className="mt-2.5 mb-0 text-[13.5px] text-ink-2">
            {notCertifiableReason}
          </p>
        )}
        {shown && <p className="mt-3 mb-0 text-[12.5px] leading-snug text-ink-3">{specimenNotice}</p>}
      </div>
      {staff && (
        <ConfirmDialog
          open={replacing !== null}
          title="Replace the current certificate?"
          body={<p>{replacing?.message}</p>}
          confirmLabel="Issue and replace"
          busy={busy === "issue"}
          onConfirm={() => replacing && issue(replacing.code)}
          onCancel={() => setReplacing(null)}
        />
      )}
    </div>
  );
}
