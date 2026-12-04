import { DIMENSION_LABEL } from "@/engine/labels";
import { DIMENSION_ORDER, type DimensionKey } from "@/engine/types";

/**
 * Five brushed-metal segments, light to dark in dimension order, sized by weight.
 * Dimensions are not grades, so they use plain pewter tones rather than grade finishes.
 */
const TONES: { bg: string; ink: string }[] = [
  { bg: "linear-gradient(180deg,#f1f3f4,#c9cfd3)", ink: "#252b2f" },
  { bg: "linear-gradient(180deg,#d9dee1,#a9b1b7)", ink: "#252b2f" },
  { bg: "linear-gradient(180deg,#bfc6cb,#8d969d)", ink: "#1f2529" },
  { bg: "linear-gradient(180deg,#9aa3aa,#6c757d)", ink: "#f4f6f7" },
  { bg: "linear-gradient(180deg,#7d868e,#535c64)", ink: "#f4f6f7" },
];

export function WeightBar({ weights, label = "Weight profile" }: { weights: Record<DimensionKey, number>; label?: string }) {
  const summary = DIMENSION_ORDER.map((k) => `${DIMENSION_LABEL[k]} ${weights[k]}%`).join(", ");
  return (
    <figure className="m-0" aria-label={`${label}: ${summary}`}>
      <div
        className="grid h-[30px] gap-[2px] rounded-[6px] bg-black/35 p-[3px] shadow-[inset_0_2px_4px_rgba(0,0,0,0.7),0_1px_0_rgba(255,255,255,0.07)]"
        style={{ gridTemplateColumns: DIMENSION_ORDER.map((k) => `${Math.max(weights[k], 0.0001)}fr`).join(" ") }}
        aria-hidden="true"
      >
        {DIMENSION_ORDER.map((k, i) => (
          <span
            key={k}
            className="flex min-w-0 items-center justify-center overflow-hidden rounded-[3px] text-[12px] font-semibold tabular-nums transition-[flex-basis] duration-300"
            style={{ background: `var(--brush), ${TONES[i].bg}`, color: TONES[i].ink }}
          >
            {weights[k] >= 6 ? `${weights[k]}%` : ""}
          </span>
        ))}
      </div>
      <dl className="m-0 mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-[12.5px]" aria-hidden="true">
        {DIMENSION_ORDER.map((k, i) => (
          <div key={k} className="flex items-center gap-1.5">
            <span className="inline-block size-[10px] rounded-[2px] shadow-[0_1px_1px_rgba(0,0,0,0.5)]" style={{ background: `var(--brush), ${TONES[i].bg}` }} />
            <dt className="text-ink-2">{DIMENSION_LABEL[k]}</dt>
            <dd className="m-0 text-ink tabular-nums">{weights[k]}%</dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}
