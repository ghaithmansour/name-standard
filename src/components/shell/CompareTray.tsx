"use client";

import Link from "next/link";
import { COMPARE_LIMIT } from "@/engine/compare";
import { useCompareTray } from "@/lib/client/compare-tray";
import { notify } from "./Notices";

/** Header indicator: four tray cells, filled for each device waiting to be compared. */
export function CompareTray() {
  const { slugs } = useCompareTray();
  const href = slugs.length ? `/compare?d=${slugs.join(",")}` : "/compare";
  return (
    <Link href={href} className="ml-auto flex items-center gap-2.5 whitespace-nowrap text-[13px] text-ink-2 no-underline hover:text-ink" aria-label={`Comparison tray: ${slugs.length} of ${COMPARE_LIMIT} devices`}>
      <span className="hidden sm:inline">
        Compare tray <span className="text-ink">{slugs.length}</span> of {COMPARE_LIMIT}
      </span>
      <span className="grid grid-cols-[repeat(4,22px)] gap-[3px] rounded p-[3px] [background:rgba(18,58,51,0.08)] shadow-[inset_0_1px_3px_rgba(18,58,51,0.21)]" aria-hidden="true">
        {Array.from({ length: COMPARE_LIMIT }, (_, i) => (
          <span key={i} className={`h-3.5 rounded-[2px] ${i < slugs.length ? "metal-silver shadow-[0_1px_1px_rgba(18,58,51,0.18)]" : "shadow-[inset_0_1px_2px_rgba(18,58,51,0.21)]"}`} />
        ))}
      </span>
    </Link>
  );
}

/** "Add to comparison" control used on device cards and the evaluation screen. */
export function AddToCompare({ slug, className = "" }: { slug: string; className?: string }) {
  const { slugs, dispatch } = useCompareTray();
  const inTray = slugs.includes(slug);
  return (
    <button
      type="button"
      className={`btn btn-line ${className}`}
      aria-pressed={inTray}
      onClick={() => {
        const error = dispatch(inTray ? { type: "remove", slug } : { type: "add", slug });
        if (error) notify(error, "warn");
        else notify(inTray ? "Removed from the comparison." : "Added to the comparison.");
      }}
    >
      {inTray ? "Remove from comparison" : "Add to comparison"}
      <span className="faint font-normal">
        ({slugs.length} of {COMPARE_LIMIT})
      </span>
    </button>
  );
}
