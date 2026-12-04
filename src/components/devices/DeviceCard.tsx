import Link from "next/link";
import { GradeMark } from "@/components/hallmark/marks";
import { AddToCompare } from "@/components/shell/CompareTray";
import { CATEGORY_LABEL, formatUsd, GRADE_LABEL } from "@/engine/labels";
import { fmtScore } from "@/lib/format";
import type { DeviceSummary } from "@/server/services/devices";

/** Lower-case a sentence-case label for use mid-sentence, leaving acronyms (NPU, TPM) alone. */
const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/** Slight, deterministic tilt so the paper tags lie in the tray like real ones. */
const TILT = ["-1.4deg", "0.9deg", "-0.5deg", "1.3deg", "-0.9deg"];

/** A device as a specimen in the tray: grade struck in metal, score on a paper tag, key facts below. */
export function DeviceCard({ device, index, heldBackBy }: { device: DeviceSummary; index: number; heldBackBy?: string[] }) {
  const d = device;
  const id = `device-${d.slug}`;
  const held = d.scoreBand && d.awardedGrade && d.scoreBand !== d.awardedGrade;
  return (
    <article
      aria-labelledby={id}
      className="flex h-full flex-col rounded-[8px] bg-black/[0.14] px-[18px] pt-4 pb-[18px] shadow-[inset_0_2px_7px_rgba(0,0,0,0.55),inset_0_-1px_0_rgba(255,255,255,0.04),0_1px_0_rgba(255,255,255,0.06)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {d.awardedGrade ? (
            <GradeMark grade={d.awardedGrade} size="md" title={`Awarded ${GRADE_LABEL[d.awardedGrade]}`} />
          ) : (
            <span className="grid h-[36px] w-[52px] place-items-center rounded-[4px] text-[11px] text-ink-3 shadow-[inset_0_0_0_1px_rgba(206,216,211,0.3)]">none</span>
          )}
          <div className="min-w-0 text-[12.5px] leading-tight">
            <div className="text-ink-2">{d.vendor}</div>
            <div className="text-ink-3">{CATEGORY_LABEL[d.category]}</div>
          </div>
        </div>
        <div
          className="ticket relative shrink-0 py-1 pr-3 pl-[18px] text-right"
          style={{ transform: `rotate(${TILT[index % TILT.length]})` }}
          aria-label={d.score === null ? "Not evaluated" : `Score ${fmtScore(d.score)} out of 100`}
          role="img"
        >
          <span aria-hidden="true" className="absolute top-1/2 left-[-5px] size-[11px] -translate-y-1/2 rounded-full bg-velvet shadow-[inset_0_1px_2px_rgba(0,0,0,0.7),0_0_0_2px_#c9ccc8,0_0_0_3px_#9ea29e]" />
          <span aria-hidden="true" className="block font-engrave text-[23px] leading-none tracking-[-0.01em]">
            {fmtScore(d.score)}
          </span>
          <span aria-hidden="true" className="block text-[10.5px] leading-tight text-[#58615b]">
            score
          </span>
        </div>
      </div>

      <h3 id={id} className="mt-3.5 mb-0 text-[19px] leading-[1.22]">
        <Link href={`/devices/${d.slug}`} className="no-underline decoration-[rgba(236,232,222,0.5)] underline-offset-[3px] hover:underline">
          {d.name}
        </Link>
      </h3>
      <p className="mt-1 mb-0 text-[13.5px] text-ink-2">{d.soc}</p>

      <dl className="mt-3.5 mb-0 grid grid-cols-3 gap-2 border-t border-pewter pt-2.5">
        <div>
          <dt className="text-[12px] text-ink-3">AI chip (NPU)</dt>
          <dd className="m-0 font-engrave text-[17px]">{d.npuTops === null ? "—" : `${d.npuTops} TOPS`}</dd>
        </div>
        <div>
          <dt className="text-[12px] text-ink-3">Memory</dt>
          <dd className="m-0 font-engrave text-[17px]">{d.ramGb === null ? "—" : `${d.ramGb} GB`}</dd>
        </div>
        <div>
          <dt className="text-[12px] text-ink-3">Indicative price</dt>
          <dd className="m-0 font-engrave text-[17px]">{formatUsd(d.priceUsd)}</dd>
        </div>
      </dl>

      {held && (
        <p className="mt-3 mb-0 flex items-start gap-2.5 text-[13px] leading-snug text-copper">
          <span className="shrink-0 pt-px">
            <GradeMark grade={d.scoreBand!} size="sm" state="ghost" />
          </span>
          <span>
            In the {GRADE_LABEL[d.scoreBand!]} range, awarded {GRADE_LABEL[d.awardedGrade!]}
            {heldBackBy?.length ? <>: held back by {heldBackBy.map(lowerFirst).join(", ")}.</> : "."}
          </span>
        </p>
      )}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-4">
        <AddToCompare slug={d.slug} className="btn-sm" />
        {d.certificateCode ? (
          <span className="text-[12.5px] text-ink-2">
            Certified <span className="mono text-ink">{d.certificateCode}</span>
          </span>
        ) : (
          <span className="text-[12.5px] text-ink-3">{d.awardedGrade === null ? "Not evaluated" : "No certificate"}</span>
        )}
      </div>
    </article>
  );
}
