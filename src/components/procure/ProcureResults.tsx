"use client";

import Link from "next/link";
import type { RefObject } from "react";
import { TCO_2026, type TcoAssumptions } from "@/engine/assumptions/tco-2026";
import { CATEGORY_LABEL, formatUsd, GRADE_LABEL, REMOTE_MGMT_LABEL } from "@/engine/labels";
import type { ProcurementLine, ProcurementResult } from "@/engine/procurement";
import type { DeviceCategory, RemoteMgmtTier } from "@/engine/types";
import { fmtScore } from "@/lib/format";
import { GradeMark, PassMark } from "@/components/hallmark/marks";
import { SampleNote } from "@/components/hallmark/ui";

export interface ProcureRequest {
  title: string;
  organization: string;
  quantity: number;
  budgetUsd: number;
  horizonYears: number;
  extendedWarranty: boolean;
  assumptions?: Partial<Pick<TcoAssumptions, "energyPriceUsdPerKwh" | "usageHoursPerYear" | "extendedWarrantyPctPerYear">>;
}

const capex = (l: ProcurementLine) => l.acquisitionUsd + l.warrantyUsd;
const years = (n: number) => `${n} year${n === 1 ? "" : "s"}`;
const units = (n: number) => `${n.toLocaleString("en-US")} unit${n === 1 ? "" : "s"}`;

const PURCHASE_FILL = "var(--brush), linear-gradient(180deg,#e9ecee,#9fa7ae)";
const WARRANTY_FILL = "repeating-linear-gradient(135deg, rgb(236 232 222 / 0.55) 0 2px, rgb(236 232 222 / 0.18) 2px 5px)";
const OVER_FILL = "repeating-linear-gradient(135deg, rgb(214 144 98 / 0.95) 0 2px, rgb(214 144 98 / 0.35) 2px 5px)";

function Gauge({ line, budget, scale }: { line: ProcurementLine; budget: number; scale: number }) {
  const pct = (x: number) => `${Math.max(0, (x / scale) * 100)}%`;
  const total = capex(line);
  const over = total > budget;
  return (
    <div className="relative h-[16px] rounded-[4px] bg-velvet/10 shadow-[inset_0_1px_3px_rgba(18,58,51,0.26),0_1px_0_rgba(255,255,255,0.06)]" aria-hidden="true">
      <div className="absolute inset-[3px]">
        <span className="absolute inset-y-0 left-0 rounded-l-[2px]" style={{ width: pct(line.acquisitionUsd), background: PURCHASE_FILL }} />
        {line.warrantyUsd > 0 && <span className="absolute inset-y-0" style={{ left: pct(line.acquisitionUsd), width: pct(line.warrantyUsd), background: WARRANTY_FILL }} />}
        {over && <span className="absolute inset-y-0" style={{ left: pct(budget), width: pct(total - budget), background: OVER_FILL }} />}
        <span className="absolute -inset-y-[6px] w-0 border-l-2 border-ink" style={{ left: pct(budget) }} />
      </div>
    </div>
  );
}

function Swatch({ fill, label }: { fill: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="inline-block h-[10px] w-[18px] rounded-[2px] shadow-[0_0_0_1px_rgba(18,58,51,0.12)]" style={{ background: fill }} />
      {label}
    </span>
  );
}

export function ProcureResults({
  result,
  request,
  devices,
  headingRef,
}: {
  result: ProcurementResult & { id: string };
  request: ProcureRequest;
  devices: Record<string, { name: string; vendor: string }>;
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  const budget = request.budgetUsd;
  const best = result.lines.find((l) => l.slug === result.bestValueSlug) ?? null;
  const scale = Math.max(budget, ...result.lines.map(capex)) * 1.06;
  const a = result.assumptions;
  const own = (k: keyof NonNullable<ProcureRequest["assumptions"]>) => request.assumptions?.[k] !== undefined && request.assumptions[k] !== TCO_2026[k];
  const name = (slug: string) => devices[slug]?.name ?? slug;
  const pdfHref = `/api/v1/reports/procurement?id=${encodeURIComponent(result.id)}`;

  return (
    <>
      <section className="well grid gap-5" aria-labelledby="best-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="best-title" ref={headingRef} tabIndex={-1} className="mb-1 text-[24px] focus:outline-none focus-visible:outline-2">
              Best value
            </h2>
            <p className="m-0 text-[14px] text-ink-2">
              {request.title} · {request.organization} · {units(request.quantity)} over {years(request.horizonYears)}, budget {formatUsd(budget)}
            </p>
          </div>
          <a href={pdfHref} className="btn btn-plate" download>
            Download procurement PDF
          </a>
        </div>

        {best ? (
          <div className="grid gap-x-6 gap-y-4 rounded-[8px] px-4 py-4 shadow-[inset_0_0_0_1px_rgba(18,58,51,0.26),inset_0_1px_0_rgba(255,255,255,0.04)] min-[640px]:grid-cols-[auto_minmax(0,1fr)] min-[640px]:px-5">
            <div className="flex items-center gap-4 min-[640px]:flex-col min-[640px]:items-center min-[640px]:justify-center">
              <GradeMark grade={best.grade} size="lg" />
              <span className="text-[12.5px] text-ink-3 min-[640px]:text-center">
                {GRADE_LABEL[best.grade]}, score {fmtScore(best.score)}
              </span>
            </div>
            <div className="min-w-0">
              <Link href={`/devices/${best.slug}`} className="font-engrave text-[26px] leading-tight no-underline hover:underline">
                {best.name}
              </Link>
              <p className="mt-1 mb-3 text-[14px] text-ink-2">
                Highest score for its cost per device-year among certifiable devices that fit the budget.{" "}
                <span className="text-ink">{formatUsd(best.budgetDeltaUsd)} under budget</span>; the budget would buy up to {units(best.affordableUnits)}.
              </p>
              <dl className="m-0 grid grid-cols-2 gap-x-5 gap-y-3 min-[900px]:grid-cols-4">
                {[
                  ["Unit price", formatUsd(best.unitPriceUsd)],
                  ["Purchase and warranty", formatUsd(capex(best))],
                  [`Cost of ownership, ${years(request.horizonYears)}`, formatUsd(best.tcoUsd)],
                  ["Per device-year", formatUsd(best.tcoPerDeviceYearUsd)],
                ].map(([t, d]) => (
                  <div key={t} className="min-w-0 border-t border-pewter pt-2">
                    <dt className="text-[12.5px] text-ink-3">{t}</dt>
                    <dd className="m-0 font-engrave text-[21px] leading-tight text-ink tabular-nums">{d}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        ) : (
          <div className="rounded-[8px] px-4 py-4 shadow-[inset_0_0_0_1px_rgba(168,95,51,0.55)]">
            <p className="m-0 font-engrave text-[20px] text-copper">No certifiable device fits the budget</p>
            <p className="mt-1 mb-0 text-[14px] text-ink-2">
              {result.lines.length === 0
                ? "No device meets the requirements. Relax a requirement; the excluded list shows what ruled out each device."
                : `${result.lines.length} device${result.lines.length === 1 ? " meets" : "s meet"} the requirements, but none that can be certified fits ${formatUsd(budget)} for ${units(request.quantity)}. Raise the budget, reduce the quantity, or turn off the extended warranty.`}
            </p>
          </div>
        )}
        <p className="m-0 text-[12.5px] text-ink-3">
          {result.withinBudgetCount} of {result.lines.length} eligible devices fit the budget. Prices are indicative; grades use sample criteria.
        </p>
      </section>

      {result.lines.length > 0 && (
        <section className="well" aria-labelledby="fit-title">
          <h2 id="fit-title" className="mb-1 text-[21px]">
            Budget fit
          </h2>
          <p className="mt-0 mb-3 text-[13.5px] text-ink-2">Purchase plus extended warranty for each device, against the {formatUsd(budget)} line.</p>
          <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[12.5px] text-ink-3" aria-hidden="true">
            <Swatch fill={PURCHASE_FILL} label="Purchase" />
            <Swatch fill={WARRANTY_FILL} label="Extended warranty" />
            <Swatch fill={OVER_FILL} label="Over budget" />
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-[14px] w-0 border-l-2 border-ink" />
              Budget
            </span>
          </div>
          <ol className="m-0 grid list-none gap-3.5 p-0">
            {result.lines.map((l, i) => {
              const delta = l.budgetDeltaUsd;
              return (
                <li key={l.slug} className="grid gap-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 text-[14px]">
                    <span className="min-w-0">
                      <span className="mr-2 font-engrave text-[16px] text-ink-3">{i + 1}</span>
                      {l.name}
                      {l.slug === result.bestValueSlug && (
                        <span className="ml-2 rounded-[3px] px-1.5 py-px text-[12px] whitespace-nowrap text-ink shadow-[inset_0_0_0_1px_rgba(18,58,51,0.6)]">Best value</span>
                      )}
                    </span>
                    <span className="tabular-nums">
                      {formatUsd(capex(l))}
                      <span className={`ml-2 text-[13px] ${l.withinBudget ? "text-ink-3" : "text-copper"}`}>
                        {delta >= 0 ? `${formatUsd(delta)} under` : `${formatUsd(-delta)} over`}
                      </span>
                    </span>
                  </div>
                  <Gauge line={l} budget={budget} scale={scale} />
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {result.lines.length > 0 && (
        <section className="well" aria-labelledby="tco-table-title">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="tco-table-title" className="text-[21px]">
              Cost of ownership over {years(request.horizonYears)}
            </h2>
            <span className="text-[12.5px] text-ink-3">Ranked by value index: score per cost per device-year, best = 100</span>
          </div>
          <ol className="m-0 list-none p-0 min-[760px]:hidden">
            {result.lines.map((l, i) => (
              <li key={l.slug} className="border-t border-pewter py-3 first:border-t-0 first:pt-0">
                <div className="flex items-start gap-2.5">
                  <span className="w-4 font-engrave text-[16px] text-ink-3">{i + 1}</span>
                  <span className="inline-flex shrink-0">
                    <GradeMark grade={l.grade} size="sm" />
                  </span>
                  <div className="min-w-0">
                    <Link href={`/devices/${l.slug}`} className="text-[14.5px] no-underline hover:underline">
                      {l.name}
                    </Link>
                    <div className="text-[12.5px] text-ink-3">
                      {formatUsd(l.unitPriceUsd)} each · score {fmtScore(l.score)}
                      {!l.certifiable && " · assessment only"}
                    </div>
                  </div>
                </div>
                <dl className="m-0 mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 pl-[26px] text-[13px]">
                  {[
                    ["Purchase and warranty", formatUsd(capex(l))],
                    ["Running costs", formatUsd(l.managementUsd + l.energyUsd)],
                    ["Total", formatUsd(l.tcoUsd)],
                    ["Per device-year", formatUsd(l.tcoPerDeviceYearUsd)],
                    ["Value index", l.valueIndex.toFixed(1)],
                    ["Budget", l.withinBudget ? "Within" : "Over"],
                  ].map(([t, d]) => (
                    <div key={t} className="min-w-0">
                      <dt className="text-[12px] text-ink-3">{t}</dt>
                      <dd className={`m-0 tabular-nums ${t === "Budget" && !l.withinBudget ? "text-copper" : "text-ink"}`}>{d}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ol>
          <div className="-mx-1 overflow-x-auto px-1 max-[759px]:hidden" tabIndex={0} role="group" aria-label="Cost table">
            <table className="ledger min-w-[760px]">
              <thead>
                <tr>
                  <th scope="col" className="w-[26px]">
                    #
                  </th>
                  <th scope="col">Device</th>
                  <th scope="col" className="text-right!">
                    Purchase and warranty
                  </th>
                  <th scope="col" className="text-right!">
                    Running costs
                  </th>
                  <th scope="col" className="text-right!">
                    Total
                  </th>
                  <th scope="col" className="text-right!">
                    Per device-year
                  </th>
                  <th scope="col" className="text-right!">
                    Value index
                  </th>
                  <th scope="col" className="text-right!">
                    In budget
                  </th>
                </tr>
              </thead>
              <tbody>
                {result.lines.map((l, i) => (
                  <tr key={l.slug}>
                    <td className="font-engrave text-[16px] text-ink-3">{i + 1}</td>
                    <td>
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex shrink-0">
                          <GradeMark grade={l.grade} size="sm" />
                        </span>
                        <div className="min-w-0">
                          <Link href={`/devices/${l.slug}`} className="no-underline hover:underline">
                            {l.name}
                          </Link>
                          <div className="text-[12.5px] text-ink-3">
                            {formatUsd(l.unitPriceUsd)} each · score {fmtScore(l.score)}
                            {!l.certifiable && " · assessment only, cannot be recommended"}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="num">
                      {formatUsd(capex(l))}
                      <div className="text-[12px] text-ink-3">
                        {formatUsd(l.acquisitionUsd)} + {formatUsd(l.warrantyUsd)}
                      </div>
                    </td>
                    <td className="num">
                      {formatUsd(l.managementUsd + l.energyUsd)}
                      <div className="text-[12px] text-ink-3">
                        {formatUsd(l.managementUsd)} + {formatUsd(l.energyUsd)}
                      </div>
                    </td>
                    <td className="num font-semibold">{formatUsd(l.tcoUsd)}</td>
                    <td className="num">{formatUsd(l.tcoPerDeviceYearUsd)}</td>
                    <td className="num">{l.valueIndex.toFixed(1)}</td>
                    <td className="num">
                      <span className="inline-flex justify-end">
                        <PassMark passed={l.withinBudget} />
                        <span className="sr-only">{l.withinBudget ? "within budget" : "over budget"}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2.5 mb-0 text-[12.5px] text-ink-3">
              Purchase and warranty shows purchase + extended warranty; running costs shows management + energy over the horizon.
            </p>
          </div>
        </section>
      )}

      <div className="grid gap-[22px] min-[1240px]:grid-cols-2">
        <section className="well" aria-labelledby="pexcluded-title">
          <h2 id="pexcluded-title" className="mb-1 text-[21px]">
            Excluded devices
          </h2>
          <p className="mt-0 mb-3 text-[13.5px] text-ink-2">
            {result.excluded.length === 0 ? "Every evaluated device meets the requirements." : "These devices miss at least one requirement, so they were not costed."}
          </p>
          {result.excluded.length > 0 && (
            <ul className="m-0 list-none p-0">
              {result.excluded.map((x) => (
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

        <section className="well" aria-labelledby="assumptions-title">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="assumptions-title" className="text-[21px]">
              Assumptions
            </h2>
            <SampleNote>Set {a.version}</SampleNote>
          </div>
          <dl className="m-0 grid gap-y-0 text-[13.5px]">
            {[
              ["Energy price", `${a.energyPriceUsdPerKwh} US$ per kWh`, own("energyPriceUsdPerKwh")],
              ["Usage", `${a.usageHoursPerYear.toLocaleString("en-US")} hours a year`, own("usageHoursPerYear")],
              ["Extended warranty", request.extendedWarranty ? `${a.extendedWarrantyPctPerYear}% of unit price per extra year` : "Not included", own("extendedWarrantyPctPerYear")],
            ].map(([t, d, mine]) => (
              <div key={t as string} className="flex justify-between gap-4 border-b border-pewter py-2">
                <dt className="text-ink-2">{t}</dt>
                <dd className="m-0 text-right text-ink">
                  {d}
                  {mine && <span className="ml-1.5 text-[12px] text-ink-3">your value</span>}
                </dd>
              </div>
            ))}
          </dl>
          <h3 className="mt-4 mb-1.5 font-text text-[13px] font-medium text-ink-3 [text-shadow:none]">Management per device-year</h3>
          <dl className="m-0 grid gap-x-5 text-[13.5px]">
            {(Object.keys(a.mgmtCostPerDeviceYearUsd) as RemoteMgmtTier[]).map((k) => (
              <div key={k} className="flex justify-between gap-3 border-b border-pewter py-1.5">
                <dt className="text-ink-2">{REMOTE_MGMT_LABEL[k]}</dt>
                <dd className="m-0 text-ink tabular-nums">{formatUsd(a.mgmtCostPerDeviceYearUsd[k])}</dd>
              </div>
            ))}
          </dl>
          <h3 className="mt-4 mb-1.5 font-text text-[13px] font-medium text-ink-3 [text-shadow:none]">Average power</h3>
          <dl className="m-0 grid gap-x-5 text-[13.5px] min-[520px]:grid-cols-2">
            {(Object.keys(a.avgPowerWatts) as DeviceCategory[]).map((k) => (
              <div key={k} className="flex justify-between gap-3 border-b border-pewter py-1.5">
                <dt className="text-ink-2">{CATEGORY_LABEL[k]}</dt>
                <dd className="m-0 text-ink tabular-nums">{a.avgPowerWatts[k]} W</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </>
  );
}
