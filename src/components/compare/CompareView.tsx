"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { COMPARE_LIMIT, type Comparison, type CompareRow } from "@/engine/compare";
import { DIMENSION_LABEL, formatUsd, GRADE_LABEL } from "@/engine/labels";
import { DIMENSION_ORDER, type GradeKey } from "@/engine/types";
import { useCompareTray } from "@/lib/client/compare-tray";
import { fmtDelta, fmtScore, fmtValue } from "@/lib/format";
import { GradeMark } from "@/components/hallmark/marks";
import { SampleNote } from "@/components/hallmark/ui";

export interface CompareColumn {
  slug: string;
  name: string;
  vendor: string;
  priceUsd: number;
  grade: GradeKey;
  scoreBand: GradeKey;
}

const GROUPS: { key: CompareRow["group"]; label: string }[] = [
  { key: "overview", label: "Score, grade and price" },
  ...DIMENSION_ORDER.map((k) => ({ key: k, label: DIMENSION_LABEL[k] })),
];
const DIMENSION_ROWS = new Set<string>(DIMENSION_ORDER);
/** The row labels stay in view while the table scrolls sideways on narrow screens. */
const STICKY = "max-[1099px]:sticky max-[1099px]:left-0 max-[1099px]:z-[1] max-[1099px]:bg-[#10322c]";

export function compareHref(slugs: string[], base?: string) {
  const b = base && base !== slugs[0] && slugs.includes(base) ? `&base=${base}` : "";
  return `/compare?d=${slugs.join(",")}${b}`;
}

/** The silver pip that marks the best value in a row. */
function Pip() {
  return (
    <>
      <span aria-hidden="true" className="inline-block size-[9px] shrink-0 rounded-full [background:var(--brush),var(--silv)] shadow-[0_0_0_1px_rgba(18,58,51,0.4)]" />
      <span className="sr-only">best</span>
    </>
  );
}

function Value({ row, i, best }: { row: CompareRow; i: number; best: boolean }) {
  const v = row.values[i];
  const pip = best ? <Pip /> : null;
  if (row.key === "grade" && typeof v === "string") {
    return (
      <span className="inline-flex items-center gap-2">
        <GradeMark grade={v as GradeKey} size="sm" />
        <span>{GRADE_LABEL[v as GradeKey]}</span>
        {pip}
      </span>
    );
  }
  if (row.key === "total_score" && typeof v === "number") {
    return (
      <span className="inline-flex items-center gap-2">
        <span className="font-engrave text-[26px] leading-none">{fmtScore(v)}</span>
        {pip}
      </span>
    );
  }
  if (DIMENSION_ROWS.has(row.key) && typeof v === "number") {
    return (
      <span className="block w-[120px]">
        <span className="inline-flex items-center gap-2">
          <span className="font-engrave text-[18px] leading-none">{fmtScore(v)}</span>
          {pip}
        </span>
        <span className="bar mt-1.5 w-full" aria-hidden="true">
          <i style={{ width: `${Math.max(0, Math.min(100, v))}%` }} />
        </span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-2">
      <span className={v === null ? "text-ink-3" : ""}>{fmtValue(v, row.unit)}</span>
      {pip}
    </span>
  );
}

export function CompareView({ comparison, columns, addable, sample }: { comparison: Comparison; columns: CompareColumn[]; addable: { slug: string; name: string }[]; sample: boolean }) {
  const router = useRouter();
  const id = useId();
  const { slugs: tray, dispatch } = useCompareTray();
  const [diffOnly, setDiffOnly] = useState(false);
  const [pending, startTransition] = useTransition();

  const slugs = columns.map((c) => c.slug);
  const base = slugs[comparison.baselineIndex];
  const n = columns.length;
  const go = (href: string) => startTransition(() => router.push(href, { scroll: false }));
  const pdfSlugs = [base, ...slugs.filter((s) => s !== base)];
  const hiddenCount = diffOnly ? comparison.rows.filter((r) => r.allEqual).length : 0;

  function remove(slug: string) {
    if (tray.includes(slug)) dispatch({ type: "remove", slug });
    go(compareHref(slugs.filter((s) => s !== slug), base === slug ? undefined : base));
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="w-full min-[560px]:w-[300px]">
          <label htmlFor={`${id}-base`} className="label">
            Baseline
          </label>
          <select id={`${id}-base`} className="field" value={base} onChange={(e) => go(compareHref(slugs, e.target.value))}>
            {columns.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        {n < COMPARE_LIMIT && addable.length > 0 && (
          <div className="w-full min-[560px]:w-[250px]">
            <label htmlFor={`${id}-add`} className="label">
              Add a device <span className="text-ink-3">({n} of {COMPARE_LIMIT})</span>
            </label>
            <select id={`${id}-add`} className="field" value="" onChange={(e) => e.target.value && go(compareHref([...slugs, e.target.value], base))}>
              <option value="">Choose a device…</option>
              {addable.map((d) => (
                <option key={d.slug} value={d.slug}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <button type="button" aria-pressed={diffOnly} onClick={() => setDiffOnly((x) => !x)} className="btn btn-line gap-2.5 font-medium">
          <span aria-hidden="true" className="relative h-[16px] w-[30px] rounded-full bg-velvet/10 shadow-[inset_0_1px_3px_rgba(18,58,51,0.24)]">
            <span
              className={`absolute top-[2px] size-[12px] rounded-full [background:var(--brush),var(--silv)] shadow-[0_1px_2px_rgba(18,58,51,0.21)] transition-[left] duration-150 ${diffOnly ? "left-[16px]" : "left-[2px]"}`}
            />
          </span>
          Show differences only
        </button>
        <a href={`/api/v1/reports/comparison?slugs=${pdfSlugs.join(",")}`} download className="btn btn-plate min-[900px]:ml-auto">
          Download comparison PDF
        </a>
      </div>

      <p className="m-0 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-3" aria-live="polite">
        <span className="inline-flex items-center gap-2">
          <Pip /> marks the best value in each row
        </span>
        <span>Differences are measured against the baseline, {columns[comparison.baselineIndex].name}.</span>
        {sample && <SampleNote />}
        {n > 1 && <span className="min-[900px]:hidden">Scroll the table sideways to see every device.</span>}
        {hiddenCount > 0 && <span className="text-ink-2">{hiddenCount === 1 ? "1 row where every device matches is hidden." : `${hiddenCount} rows where every device matches are hidden.`}</span>}
      </p>

      <div role="region" aria-label="Comparison table (scrolls sideways on small screens)" tabIndex={0} className="well overflow-x-auto px-0 pt-4 pb-2">
        <table aria-label="Device comparison" aria-busy={pending} className={`ledger table-fixed transition-opacity ${pending ? "opacity-60" : ""}`} style={{ minWidth: 136 + n * 176 }}>
          <colgroup>
            <col className="w-[136px] min-[900px]:w-[230px]" />
            {columns.map((c) => (
              <col key={c.slug} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className={`${STICKY} pl-4 align-bottom min-[900px]:pl-6`}>
                <span className="sr-only">Measure</span>
              </th>
              {columns.map((c, i) => {
                const held = c.scoreBand !== c.grade;
                return (
                  <th key={c.slug} scope="col" data-testid="compare-device" className="pr-4 align-top">
                    <div className="flex items-start justify-between gap-2">
                      <GradeMark grade={c.grade} size="md" />
                      <button
                        type="button"
                        onClick={() => remove(c.slug)}
                        aria-label={`Remove ${c.name} from the comparison`}
                        title="Remove from the comparison"
                        className="-mt-1 -mr-1 flex size-8 items-center justify-center rounded text-ink-3 hover:text-ink"
                      >
                        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                          <path d="M2 2 L10 10 M10 2 L2 10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                        </svg>
                      </button>
                    </div>
                    <Link href={`/devices/${c.slug}`} className="mt-2 block font-engrave text-[17px] leading-tight font-normal text-ink no-underline hover:underline">
                      {c.name}
                    </Link>
                    <span className="mt-1 block text-[12.5px] font-normal text-ink-3">
                      {c.vendor} · {formatUsd(c.priceUsd)}
                    </span>
                    {held && <span className="mt-0.5 block text-[12.5px] font-normal text-copper">{GRADE_LABEL[c.scoreBand]} range, held back</span>}
                    {i === comparison.baselineIndex && (
                      <span className="mt-1.5 inline-block rounded-[3px] px-1.5 py-px text-[12px] font-normal text-ink-2 shadow-[inset_0_0_0_1px_rgba(18,58,51,0.4)]">Baseline</span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          {GROUPS.map((g) => {
            const rows = comparison.rows.filter((r) => r.group === g.key);
            if (rows.length === 0) return null;
            const allHidden = diffOnly && rows.every((r) => r.allEqual);
            return (
              <tbody key={g.key} hidden={allHidden}>
                <tr>
                  <th scope="colgroup" colSpan={n + 1} className="border-b-0! pt-6 pb-1.5 pl-4 min-[900px]:pl-6">
                    <span className={`inline-block max-[1099px]:sticky max-[1099px]:left-4 font-engrave text-[17px] font-normal text-ink [text-shadow:0_1px_0_rgba(18,58,51,0.16)]`}>{g.label}</span>
                  </th>
                </tr>
                {rows.map((r) => (
                  <tr key={r.key} data-row={r.key} hidden={diffOnly && r.allEqual}>
                    <th scope="row" className={`${STICKY} pl-4 align-top text-[13px] font-normal text-ink-2 min-[900px]:pl-6 min-[900px]:text-[14px]`}>
                      {DIMENSION_ROWS.has(r.key) ? (
                        <>
                          <span className="text-ink">Dimension score</span>
                          <span className="sr-only"> for {r.label}</span>
                        </>
                      ) : (
                        r.label
                      )}
                      {r.better === "lower" && <span className="block text-[12px] text-ink-3">lower is better</span>}
                    </th>
                    {columns.map((c, i) => {
                      const isBest = r.best.includes(i) && r.best.length < n;
                      const delta = i === comparison.baselineIndex ? "" : fmtDelta(r.deltas[i], r.unit);
                      return (
                        <td key={c.slug} data-device={c.slug} data-best={isBest ? "true" : undefined} className="pr-4 align-top tabular-nums">
                          <Value row={r} i={i} best={isBest} />
                          {delta && <span className="mt-1 block text-[12.5px] text-ink-3">{delta}</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            );
          })}
        </table>
      </div>
    </div>
  );
}
