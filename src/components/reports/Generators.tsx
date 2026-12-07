"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type MouseEvent, type ReactNode } from "react";
import { GRADE_LABEL } from "@/engine/labels";
import type { GradeKey } from "@/engine/types";
import { COMPARE_LIMIT } from "@/engine/compare";
import { useCompareTray } from "@/lib/client/compare-tray";
import { fmtDate, fmtScore } from "@/lib/format";
import { notify } from "@/components/shell/Notices";

export interface DeviceOption {
  slug: string;
  name: string;
  score: number;
  grade: GradeKey;
}
export interface AnalysisOption {
  id: string;
  title: string;
  organization: string;
  quantity: number;
  budgetUsd: number;
  createdAt: string;
}
export interface CertificateChoice {
  code: string;
  deviceName: string;
  grade: GradeKey;
}

const filenameOf = (res: Response) => /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "name-standard-report.pdf";

/**
 * A direct link to the PDF. With scripts on, the file is fetched so the page can show progress,
 * report a failure in words, and refresh the report log once the file is saved.
 */
function DownloadLink({ href, label, reason }: { href: string | null; label: string; reason?: string }) {
  const router = useRouter();
  const errId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onClick(e: MouseEvent<HTMLAnchorElement>) {
    if (!href || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(href);
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error?.message ?? "The report could not be generated. Try again in a moment.");
      }
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = filenameOf(res);
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      notify(`${label.replace(/^Download /, "")} saved. It is now listed in the report log.`);
      router.refresh();
    } catch (err) {
      setError(err instanceof TypeError ? "The report could not be downloaded. Check your connection and try again." : (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {href ? (
        <a href={href} download onClick={onClick} aria-busy={busy} aria-describedby={error ? errId : undefined} className="btn btn-plate">
          {label}
        </a>
      ) : (
        <button type="button" className="btn btn-plate" disabled aria-describedby={errId}>
          {label}
        </button>
      )}
      <span aria-live="polite" className="text-[13px] text-ink-3">
        {busy ? "Preparing the PDF…" : null}
      </span>
      {(error || (!href && reason)) && (
        <p id={errId} role={error ? "alert" : undefined} className={`m-0 basis-full text-[13.5px] ${error ? "text-copper" : "text-ink-3"}`}>
          {error ?? reason}
        </p>
      )}
    </div>
  );
}

/** A small paper sheet, the report's specimen tag. */
function Sheet({ seal = false }: { seal?: boolean }) {
  return (
    <svg width="30" height="38" viewBox="0 0 30 38" aria-hidden="true" className="shrink-0 drop-shadow-[0_4px_5px_rgba(18,58,51,0.18)]">
      <path d="M1 1 H21 L29 9 V37 H1 Z" fill="#E9E6DD" />
      <path d="M21 1 V9 H29" fill="#cfcabd" />
      {[15, 20, 25].map((y) => (
        <rect key={y} x="6" y={y} width={y === 25 ? 11 : 18} height="1.6" rx="0.8" fill="#9aa39d" />
      ))}
      {seal ? <circle cx="21" cy="30" r="3.6" fill="none" stroke="#7d8680" strokeWidth="1.2" /> : <rect x="6" y="9" width="10" height="2.4" rx="1" fill="#5c655f" />}
    </svg>
  );
}

function Generator({ id, title, contents, seal, children }: { id: string; title: string; contents: string; seal?: boolean; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-title`} className="grid gap-x-8 gap-y-3 border-t border-pewter py-5 first-of-type:border-t-0 first-of-type:pt-1 last:pb-1 min-[760px]:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <div className="flex gap-3.5">
        <Sheet seal={seal} />
        <div>
          <h3 id={`${id}-title`} className="m-0 text-[19px] leading-tight">
            {title}
          </h3>
          <p className="m-0 mt-1 text-[13.5px] text-ink-2">{contents}</p>
        </div>
      </div>
      <div className="grid content-start gap-3">{children}</div>
    </section>
  );
}

const deviceLabel = (d: DeviceOption) => `${d.name} — ${fmtScore(d.score)}, ${GRADE_LABEL[d.grade]}`;

export function EvaluationGenerator({ devices }: { devices: DeviceOption[] }) {
  const id = useId();
  const [slug, setSlug] = useState(devices[0]?.slug ?? "");
  return (
    <Generator id={id} title="Evaluation report" contents="Score and awarded grade, held-back reasons, dimension table, next-grade requirements, evidence and the full criteria trace.">
      <div>
        <label htmlFor={`${id}-device`} className="label">
          Device<span className="sr-only"> for the evaluation report</span>
        </label>
        <select id={`${id}-device`} className="field" value={slug} onChange={(e) => setSlug(e.target.value)}>
          {devices.map((d) => (
            <option key={d.slug} value={d.slug}>
              {deviceLabel(d)}
            </option>
          ))}
        </select>
      </div>
      <DownloadLink href={slug ? `/api/v1/reports/evaluation?slug=${encodeURIComponent(slug)}` : null} label="Download evaluation PDF" reason="No device has been evaluated yet." />
    </Generator>
  );
}

export function ComparisonGenerator({ devices }: { devices: DeviceOption[] }) {
  const id = useId();
  const { slugs: tray } = useCompareTray();
  // Until the visitor changes the selection, it follows the compare tray.
  const [chosen, setChosen] = useState<string[] | null>(null);
  const byslug = new Map(devices.map((d) => [d.slug, d]));
  const selected = (chosen ?? tray).filter((s) => byslug.has(s)).slice(0, COMPARE_LIMIT);
  const fromTray = chosen === null && selected.length > 0;
  const full = selected.length >= COMPARE_LIMIT;
  const href = selected.length >= 2 ? `/api/v1/reports/comparison?slugs=${selected.map(encodeURIComponent).join(",")}` : null;

  return (
    <Generator id={id} title="Comparison report" contents="Two to four devices on aligned rows, with best values marked and differences from the first device, the baseline.">
      <div>
        <p className="label" id={`${id}-chosen`}>
          Devices <span className="text-ink-3">({selected.length} of {COMPARE_LIMIT}{fromTray ? ", from your compare tray" : ""})</span>
        </p>
        {selected.length > 0 ? (
          <ul aria-labelledby={`${id}-chosen`} className="m-0 flex list-none flex-wrap gap-2 p-0">
            {selected.map((s, i) => (
              <li key={s} className="flex items-center gap-1 rounded-[5px] py-1 pr-1 pl-2.5 text-[13.5px] shadow-[inset_0_0_0_1px_rgba(18,58,51,0.32)]">
                {i === 0 && <span className="text-ink-3">Baseline: </span>}
                {byslug.get(s)!.name}
                <button
                  type="button"
                  onClick={() => setChosen(selected.filter((x) => x !== s))}
                  aria-label={`Remove ${byslug.get(s)!.name} from the comparison report`}
                  className="flex size-7 items-center justify-center rounded text-ink-3 hover:text-ink"
                >
                  <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true">
                    <path d="M2 2 L10 10 M10 2 L2 10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-[13.5px] text-ink-3">None yet. Add devices below, or fill the compare tray from the catalogue.</p>
        )}
      </div>
      <div>
        <label htmlFor={`${id}-add`} className="label">
          Add a device<span className="sr-only"> to the comparison report</span>
        </label>
        <select
          id={`${id}-add`}
          className="field"
          value=""
          disabled={full}
          aria-describedby={full ? `${id}-full` : undefined}
          onChange={(e) => e.target.value && setChosen([...selected, e.target.value])}
        >
          <option value="">{full ? "Four devices chosen" : "Choose a device…"}</option>
          {devices
            .filter((d) => !selected.includes(d.slug))
            .map((d) => (
              <option key={d.slug} value={d.slug}>
                {deviceLabel(d)}
              </option>
            ))}
        </select>
        {full && (
          <p id={`${id}-full`} className="m-0 mt-1 text-[12.5px] text-ink-3">
            A comparison holds {COMPARE_LIMIT} devices. Remove one to choose another.
          </p>
        )}
      </div>
      <DownloadLink href={href} label="Download comparison PDF" reason={selected.length === 0 ? "Choose at least two devices." : "Choose one more device."} />
    </Generator>
  );
}

export function ProcurementGenerator({ analyses }: { analyses: AnalysisOption[] }) {
  const id = useId();
  const [analysisId, setAnalysisId] = useState(analyses[0]?.id ?? "");
  return (
    <Generator id={id} title="Procurement report" contents="Inputs, best value, ranked cost lines, ineligible devices and the full set of cost assumptions.">
      {analyses.length === 0 ? (
        <p className="m-0 text-[13.5px] text-ink-2">
          No procurement analyses yet.{" "}
          <Link href="/procure" className="text-ink">
            Run one on the Procure page
          </Link>{" "}
          and it will appear here.
        </p>
      ) : (
        <div>
          <label htmlFor={`${id}-analysis`} className="label">
            Procurement analysis<span className="sr-only"> for the report</span>
          </label>
          <select id={`${id}-analysis`} className="field" value={analysisId} onChange={(e) => setAnalysisId(e.target.value)}>
            {analyses.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title} — {a.organization}, {fmtDate(a.createdAt)}
              </option>
            ))}
          </select>
        </div>
      )}
      <DownloadLink href={analysisId ? `/api/v1/reports/procurement?id=${encodeURIComponent(analysisId)}` : null} label="Download procurement PDF" reason="Run a procurement analysis first." />
    </Generator>
  );
}

export function CertificateGenerator({ certificates }: { certificates: CertificateChoice[] }) {
  const id = useId();
  const [code, setCode] = useState(certificates[0]?.code ?? "");
  return (
    <Generator id={id} seal title="Certificate" contents="The certificate with its grade mark, fingerprint, a QR code to public verification and the specimen notice.">
      {certificates.length === 0 ? (
        <p className="m-0 text-[13.5px] text-ink-2">
          No active certificates. Issue one from a device’s evaluation page, or see the{" "}
          <Link href="/certify" className="text-ink">
            certificate registry
          </Link>
          .
        </p>
      ) : (
        <div>
          <label htmlFor={`${id}-code`} className="label">
            Certificate<span className="sr-only"> for the report</span>
          </label>
          <select id={`${id}-code`} className="field" value={code} onChange={(e) => setCode(e.target.value)}>
            {certificates.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.deviceName}, {GRADE_LABEL[c.grade]}
              </option>
            ))}
          </select>
        </div>
      )}
      <DownloadLink href={code ? `/api/v1/reports/certificate?code=${encodeURIComponent(code)}` : null} label="Download certificate PDF" reason="Issue a certificate first." />
    </Generator>
  );
}
