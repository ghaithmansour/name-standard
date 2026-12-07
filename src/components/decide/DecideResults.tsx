"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { RefObject } from "react";
import type { DecisionProfile } from "@/engine/decision";
import { formatUsd, GRADE_LABEL } from "@/engine/labels";
import { fmtScore } from "@/lib/format";
import { GradeMark, PassMark } from "@/components/hallmark/marks";
import { SampleNote } from "@/components/hallmark/ui";
import { notify } from "@/components/shell/Notices";
import { COMPARE_LIMIT } from "@/engine/compare";
import { useCompareTray } from "@/lib/client/compare-tray";
import type { RecommendationResponse } from "@/server/services/analysis";
import { WeightBar } from "@/components/hallmark/WeightBar";

/** Query string that pre-fills /procure with the requirements used for this ranking. */
export function procureHref(p: DecisionProfile): string {
  const q = new URLSearchParams();
  q.set("orgType", p.orgType);
  q.set("quantity", String(p.fleetSize));
  if (p.minGrade) q.set("minGrade", p.minGrade);
  const r = p.requirements;
  if (r.categories?.length) q.set("categories", r.categories.join(","));
  if (r.os?.length) q.set("os", r.os.join(","));
  if (r.copilotPlus) q.set("copilotPlus", "1");
  if (r.minRamGb !== undefined) q.set("minRamGb", String(r.minRamGb));
  if (r.maxWeightKg !== undefined) q.set("maxWeightKg", String(r.maxWeightKg));
  if (r.minNpuTops !== undefined) q.set("minNpuTops", String(r.minNpuTops));
  if (p.maxUnitPriceUsd !== undefined) q.set("budgetUsd", String(p.maxUnitPriceUsd * p.fleetSize));
  return `/procure?${q.toString()}`;
}

function Reading({ label, value, emphasis = false }: { label: string; value: number; emphasis?: boolean }) {
  return (
    <div className="grid min-w-0 gap-1">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[12.5px] text-ink-3">{label}</span>
        <span className={emphasis ? "font-engrave text-[24px] leading-none text-ink" : "text-[14px] font-semibold text-ink tabular-nums"}>{fmtScore(value)}</span>
      </div>
      <span className="bar" aria-hidden="true">
        <i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </span>
    </div>
  );
}

export function DecideResults({
  data,
  profile,
  stale,
  headingRef,
}: {
  data: RecommendationResponse;
  profile: DecisionProfile;
  stale: boolean;
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  const router = useRouter();
  const { slugs, dispatch } = useCompareTray();
  const top = data.ranked.slice(0, 3).map((r) => r.slug);
  const name = (slug: string) => data.devices[slug]?.name ?? slug;

  function compareTop() {
    const missing = top.filter((s) => !slugs.includes(s));
    if (slugs.length + missing.length <= COMPARE_LIMIT) {
      for (const s of missing) dispatch({ type: "add", slug: s });
      if (missing.length) notify(`Added ${missing.length} device${missing.length === 1 ? "" : "s"} to the comparison tray.`);
    } else {
      notify(`The comparison tray is full, so the top ${top.length} open without being added to it.`, "warn");
    }
    router.push(`/compare?d=${top.join(",")}`);
  }

  return (
    <>
      <section className="well grid gap-5" aria-labelledby="shortlist-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="shortlist-title" ref={headingRef} tabIndex={-1} className="mb-1 text-[24px] focus:outline-none focus-visible:outline-2">
              Shortlist
            </h2>
            <p className="m-0 text-[14px] text-ink-2">
              {data.ranked.length} of {data.ranked.length + data.excluded.length} devices meet every requirement, ranked by fit and value for money.
            </p>
          </div>
          <SampleNote>Sample rules</SampleNote>
        </div>

        {stale && (
          <p className="m-0 rounded-[5px] px-3 py-2 text-[13.5px] text-copper shadow-[inset_0_0_0_1px_rgba(168,95,51,0.6)]" role="status">
            The brief has changed since this ranking. Select Rank devices again to update it.
          </p>
        )}

        <div>
          <h3 className="mb-2.5 font-text text-[13px] font-medium text-ink-3 [text-shadow:none]">Final weight profile</h3>
          <WeightBar weights={data.weights} label="Final weight profile" />
        </div>

        {data.ranked.length > 0 && (
          <div className="flex flex-wrap gap-2.5">
            {top.length >= 2 && (
              <button type="button" className="btn btn-plate" onClick={compareTop}>
                Compare top {top.length}
              </button>
            )}
            <Link href={procureHref(profile)} className="btn btn-line">
              Start procurement
            </Link>
          </div>
        )}

        {data.ranked.length === 0 ? (
          <p className="m-0 text-[14.5px] text-ink-2">
            No device meets every requirement. Relax one of them and rank again; the excluded list below shows what ruled out each device.
          </p>
        ) : (
          <ol className="m-0 list-none p-0" aria-label="Ranked shortlist">
            {data.ranked.map((r) => {
              const d = data.devices[r.slug];
              return (
                <li
                  key={r.slug}
                  className="grid grid-cols-[38px_minmax(0,1fr)] gap-x-3 gap-y-3 min-[760px]:gap-y-2.5 border-t border-pewter py-4 first:border-t-0 first:pt-1 min-[760px]:grid-cols-[46px_minmax(0,1fr)_minmax(0,210px)] min-[760px]:gap-x-5"
                >
                  <span data-testid="rank" className="font-engrave text-[34px] leading-none text-ink [text-shadow:0_-1px_0_rgba(18,58,51,0.19),0_1px_0_rgba(255,255,255,0.12)]">
                    {r.rank}
                  </span>
                  <div className="flex min-w-0 items-start gap-3">
                    {d && (
                      <span className="inline-flex shrink-0">
                        <GradeMark grade={d.grade} size="md" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <Link href={`/devices/${r.slug}`} className="font-engrave text-[19px] leading-snug no-underline hover:underline">
                        {name(r.slug)}
                      </Link>
                      {d && (
                        <p className="m-0 text-[13px] text-ink-3">
                          {d.vendor} · {formatUsd(d.priceUsd)} · score {fmtScore(d.score)}, {GRADE_LABEL[d.grade]}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="col-span-2 grid gap-1.5 min-[760px]:col-span-1 min-[760px]:col-start-2">
                    <ul className="m-0 grid list-none content-start gap-1 p-0 text-[13.5px] text-ink-2" aria-label="Reasons">
                      {r.reasons.map((t) => (
                        <li key={t} className="flex gap-2">
                          <PassMark passed />
                          <span>{t}</span>
                        </li>
                      ))}
                    </ul>
                    {r.tradeoffs.length > 0 && (
                      <ul className="m-0 grid list-none content-start gap-1 p-0 text-[13.5px] text-ink-3" aria-label="Trade-offs">
                        {r.tradeoffs.map((t) => (
                          <li key={t} className="flex gap-2">
                            <span aria-hidden="true" className="mt-px w-[14px] shrink-0 text-center text-ink-3">
                              –
                            </span>
                            <span>
                              <span className="sr-only">Trade-off: </span>
                              {t}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="col-span-2 grid content-start gap-2.5 min-[760px]:col-span-1 min-[760px]:col-start-3 min-[760px]:row-span-2 min-[760px]:row-start-1">
                    <Reading label="Final" value={r.final} emphasis />
                    <div className="grid grid-cols-2 gap-3">
                      <Reading label="Fit" value={r.fit} />
                      <Reading label="Value" value={r.value} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <div className="grid gap-[22px] min-[1240px]:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <section className="well" aria-labelledby="excluded-title">
          <h2 id="excluded-title" className="mb-1 text-[21px]">
            Excluded devices
          </h2>
          <p className="mt-0 mb-3 text-[13.5px] text-ink-2">
            {data.excluded.length === 0 ? "No device was excluded by the requirements." : "Each device below misses at least one hard requirement."}
          </p>
          {data.excluded.length > 0 && (
            <ul className="m-0 list-none p-0">
              {data.excluded.map((x) => (
                <li key={x.slug} className="border-t border-pewter py-2.5 first:border-t-0 first:pt-0">
                  <Link href={`/devices/${x.slug}`} className="text-[14.5px] text-ink no-underline hover:underline">
                    {name(x.slug)}
                  </Link>
                  <ul className="m-0 mt-1 grid list-none gap-0.5 p-0 text-[13.5px] text-copper">
                    {x.reasons.map((t) => (
                      <li key={t} className="flex gap-2">
                        <PassMark passed={false} />
                        <span>{t}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="well" aria-labelledby="rules-title">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="rules-title" className="text-[21px]">
              Rules applied
            </h2>
            <SampleNote>Sample rules</SampleNote>
          </div>
          <ol className="m-0 grid list-none gap-2.5 p-0 text-[13.5px] text-ink-2 [counter-reset:rule]">
            {data.rulesApplied.map((t) => (
              <li
                key={t}
                className="grid grid-cols-[22px_1fr] gap-1 [counter-increment:rule] before:font-engrave before:text-[15px] before:text-ink-3 before:content-[counter(rule)]"
              >
                <span>{t}</span>
              </li>
            ))}
          </ol>
          <p className="mt-4 mb-0 text-[12.5px] text-ink-3">These rules are placeholders for demonstration and are not a procurement standard.</p>
        </section>
      </div>
    </>
  );
}
