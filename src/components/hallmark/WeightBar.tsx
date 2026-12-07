import { DIMENSION_LABEL } from "@/engine/labels";
import { DIMENSION_ORDER, type DimensionKey } from "@/engine/types";

/**
 * Five brushed-metal segments, light to dark in dimension order, each as wide as its weight.
 * Dimensions are not grades, so they use plain pewter tones rather than grade finishes.
 */
const TONES: { bg: string; ink: string }[] = [
  { bg: "linear-gradient(180deg,#f1f3f4,#c9cfd3)", ink: "#252b2f" },
  { bg: "linear-gradient(180deg,#d9dee1,#a9b1b7)", ink: "#252b2f" },
  { bg: "linear-gradient(180deg,#bfc6cb,#8d969d)", ink: "#1f2529" },
  { bg: "linear-gradient(180deg,#9aa3aa,#6c757d)", ink: "#f4f6f7" },
  { bg: "linear-gradient(180deg,#7d868e,#535c64)", ink: "#f4f6f7" },
];

/**
 * Dimension weights as one groove. The same bar shows the framework's weights (Evaluate) and a brief's
 * re-weighted profile (Decide), so the two read as one scale. The legend is the accessible list.
 */
export function WeightBar({ weights, label = "Dimension weights", linkToDimensions = false }: { weights: Record<DimensionKey, number>; label?: string; linkToDimensions?: boolean }) {
  return (
    <figure className="m-0">
      <div
        className="grid h-[30px] gap-[2px] rounded-[6px] bg-velvet/10 p-[3px] shadow-[inset_0_2px_4px_rgba(18,58,51,0.24),0_1px_0_rgba(255,255,255,0.07)]"
        style={{ gridTemplateColumns: DIMENSION_ORDER.map((k) => `${Math.max(weights[k], 0.0001)}fr`).join(" ") }}
        aria-hidden="true"
      >
        {DIMENSION_ORDER.map((k, i) => (
          <span
            key={k}
            className="flex min-w-0 items-center justify-center overflow-hidden rounded-[3px] text-[12px] font-semibold tabular-nums"
            style={{ background: `var(--brush), ${TONES[i].bg}`, color: TONES[i].ink }}
          >
            {weights[k] >= 6 ? `${weights[k]}%` : ""}
          </span>
        ))}
      </div>
      <ol aria-label={label} className="m-0 mt-2.5 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0 text-[12.5px]">
        {DIMENSION_ORDER.map((k, i) => (
          <li key={k} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block size-[10px] rounded-[2px] shadow-[0_1px_1px_rgba(18,58,51,0.18)]" style={{ background: `var(--brush), ${TONES[i].bg}` }} />
            {linkToDimensions ? (
              <a href={`#dim-${k}`} className="text-ink-2 no-underline hover:text-ink hover:underline">
                {DIMENSION_LABEL[k]}
              </a>
            ) : (
              <span className="text-ink-2">{DIMENSION_LABEL[k]}</span>
            )}
            <span className="text-ink tabular-nums">
              {weights[k]}%<span className="sr-only"> of the total</span>
            </span>
          </li>
        ))}
      </ol>
    </figure>
  );
}
