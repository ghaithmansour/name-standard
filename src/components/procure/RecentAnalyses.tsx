import Link from "next/link";
import { formatUsd } from "@/engine/labels";

export interface RecentAnalysis {
  id: string;
  title: string;
  organization: string;
  quantity: number;
  budgetUsd: number;
  createdAt: string;
}

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

/** Saved analyses, newest first. Each can be reopened or downloaded as a PDF. */
export function RecentAnalyses({ items, currentId }: { items: RecentAnalysis[]; currentId?: string }) {
  return (
    <section className="well" aria-labelledby="recent-title">
      <h2 id="recent-title" className="mb-1 text-[21px]">
        Recent analyses
      </h2>
      {items.length === 0 ? (
        <p className="m-0 text-[14px] text-ink-2">No analyses yet. Each one you run is saved here and in Reports.</p>
      ) : (
        <ul className="m-0 mt-2 list-none p-0">
          {items.map((r) => (
            <li key={r.id} className="grid gap-x-4 gap-y-1 border-t border-pewter py-2.5 first:border-t-0 min-[640px]:grid-cols-[minmax(0,1fr)_auto] min-[640px]:items-center">
              <div className="min-w-0">
                <span className="text-[14.5px] text-ink">{r.title}</span>
                {r.id === currentId && <span className="ml-2 text-[12px] text-ink-3">open now</span>}
                <span className="block text-[12.5px] text-ink-3">
                  {r.organization} · {r.quantity.toLocaleString("en-US")} units · {formatUsd(r.budgetUsd)} · {when(r.createdAt)} UTC
                </span>
              </div>
              <div className="flex gap-2">
                <Link href={`/procure?id=${r.id}`} className="btn btn-line btn-sm" aria-label={`Open ${r.title}`}>
                  Open
                </Link>
                <a href={`/api/v1/reports/procurement?id=${r.id}`} className="btn btn-line btn-sm" download aria-label={`Download the PDF for ${r.title}`}>
                  PDF
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
