import { GRADE_LABEL } from "@/engine/labels";
import type { GradeKey } from "@/engine/types";
import { GradeMark } from "./marks";

export interface GradeBand {
  key: GradeKey;
  minScore: number;
}

/**
 * Where a score sits on the grade scale, in percent. Segments are drawn equal width (low to high)
 * and the needle is placed proportionally inside its segment, so unequal ranges stay readable.
 */
export function needlePosition(score: number, grades: GradeBand[]): number {
  const asc = [...grades].sort((a, b) => a.minScore - b.minScore);
  const i = Math.max(0, asc.findLastIndex((g) => score >= g.minScore));
  const lo = asc[i].minScore;
  const hi = i + 1 < asc.length ? asc[i + 1].minScore : 100;
  const within = hi > lo ? Math.min(1, Math.max(0, (score - lo) / (hi - lo))) : 0;
  return ((i + within) / asc.length) * 100;
}

export function ScoreScale({ score, grades, awarded }: { score: number; grades: GradeBand[]; awarded: GradeKey }) {
  const asc = [...grades].sort((a, b) => a.minScore - b.minScore);
  const cols = { gridTemplateColumns: `repeat(${asc.length}, 1fr)` };
  return (
    <figure className="m-0 mt-6 mb-2" aria-label={`Score ${score.toFixed(1)} on the grade scale; awarded ${GRADE_LABEL[awarded]}`}>
      <div className="mb-2 grid" style={cols}>
        {asc.map((g, i) => {
          const upper = i + 1 < asc.length ? (asc[i + 1].minScore - 0.1).toFixed(1) : "100";
          const isAwarded = g.key === awarded;
          return (
            <div key={g.key} className="flex flex-col items-center gap-0.5 text-center text-[12px] text-ink-3">
              <GradeMark grade={g.key} size="sm" />
              <b className={`text-[12.5px] font-medium ${isAwarded ? "text-ink" : "text-ink-2"}`}>
                {GRADE_LABEL[g.key]}
                {isAwarded && <span className="sr-only"> (awarded)</span>}
              </b>
              <span>{g.minScore === 0 ? `below ${asc[1]?.minScore ?? ""}` : `${g.minScore}–${upper}`}</span>
            </div>
          );
        })}
      </div>
      <div className="relative pb-6">
        <div className="grid h-[14px] gap-[2px] rounded-[7px] bg-black/35 p-[2px] shadow-[inset_0_2px_4px_rgba(0,0,0,0.7),0_1px_0_rgba(255,255,255,0.07)]" style={cols}>
          {asc.map((g) => (
            <span key={g.key} className={`metal-${g.key} rounded-[4px]`} />
          ))}
        </div>
        <div className="absolute -top-1.5 h-[24px] w-0 border-l-[1.5px] border-ink" style={{ left: `${needlePosition(score, grades)}%` }} aria-hidden="true">
          <span className="absolute -top-px -left-[6px] border-x-[5px] border-t-[7px] border-x-transparent border-t-ink" />
          <span className="absolute top-[25px] -left-[30px] w-[60px] text-center text-[12.5px] leading-none font-semibold text-ink">{score.toFixed(1)}</span>
        </div>
      </div>
    </figure>
  );
}
