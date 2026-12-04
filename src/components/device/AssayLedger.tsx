import type { DimensionResult } from "@/engine/types";
import { fmtValue } from "@/lib/format";

/** How the score is built: each dimension's score, weight and contribution to the total. */
export function DimensionLedger({ dimensions, total }: { dimensions: DimensionResult[]; total: number }) {
  return (
    <table className="ledger mt-[30px]">
      <caption className="sr-only">How the score is built</caption>
      <thead>
        <tr>
          <th scope="col">Dimension</th>
          <th scope="col" className="num">
            Weight
          </th>
          <th scope="col" className="num">
            Score
          </th>
          <th scope="col" className="num pr-0!">
            Adds
          </th>
        </tr>
      </thead>
      <tbody>
        {dimensions.map((d) => (
          <tr key={d.key}>
            <th scope="row" className="border-pewter py-[11px] pr-3.5 pb-2.5 text-[14px] font-normal text-ink">
              <span className="mb-1.5 block">{d.label}</span>
              <span className="bar" aria-hidden="true">
                <i style={{ width: `${Math.max(0, Math.min(100, d.score))}%` }} />
              </span>
            </th>
            <td className="num pl-3.5 text-ink-3">{d.weight}%</td>
            <td className="num pl-3.5">{d.score.toFixed(1)}</td>
            <td className="num pr-0! pl-3.5 font-semibold">{d.contribution.toFixed(2)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td colSpan={3} className="border-b-0 pt-[13px] font-engrave text-[17px]">
            Total score
          </td>
          <td className="num border-b-0 pt-[13px] pr-0! font-engrave text-[19px]">{total.toFixed(2)}</td>
        </tr>
      </tfoot>
    </table>
  );
}

/** Per-dimension trace of every criterion: the published value, its 0–100 score and its weight. */
export function CriteriaTrace({ dimensions }: { dimensions: DimensionResult[] }) {
  return (
    <div className="mt-7">
      <h3 className="mb-1 text-[17px]">Criteria trace</h3>
      <p className="mt-0 mb-2.5 text-[13px] text-ink-3">
        Each dimension is the weighted average of its criteria. A value the manufacturer does not state scores 0; a criterion that does not apply to this form factor is left out and the other weights
        rescale.
      </p>
      {dimensions.map((d) => {
        const missing = d.criteria.filter((c) => c.status === "missing").length;
        const na = d.criteria.filter((c) => c.status === "not_applicable").length;
        return (
          <details key={d.key} className="group border-t border-pewter last:border-b">
            <summary className="flex cursor-pointer list-none items-center gap-3 py-2.5 text-[14px] [&::-webkit-details-marker]:hidden">
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-90">
                <path d="M3 1.5 L7 5 L3 8.5" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-ink-3" />
              </svg>
              <span className="flex-1">{d.label}</span>
              <span className="text-right text-[12.5px] text-ink-3">
                {d.criteria.length} criteria
                {missing > 0 && <span className="text-copper"> · {missing} not stated</span>}
                {na > 0 && <> · {na} not applicable</>}
              </span>
            </summary>
            <div className="overflow-x-auto pb-3">
              <table className="ledger text-[13.5px]">
                <caption className="sr-only">{d.label} criteria</caption>
                <thead>
                  <tr>
                    <th scope="col">Criterion</th>
                    <th scope="col">Published value</th>
                    <th scope="col" className="num">
                      Weight
                    </th>
                    <th scope="col" className="num pr-0!">
                      Score
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {d.criteria.map((c) => (
                    <tr key={c.key} className={c.status === "not_applicable" ? "text-ink-3" : undefined}>
                      <th scope="row" className="py-2 pr-2.5 text-left text-[13.5px] font-normal text-inherit">
                        {c.label}
                      </th>
                      <td className="py-2">
                        {c.status === "missing" ? (
                          <span className="text-copper">not stated</span>
                        ) : c.status === "not_applicable" ? (
                          <span>not applicable</span>
                        ) : (
                          fmtValue(c.rawValue, c.unit)
                        )}
                      </td>
                      <td className="num py-2">{c.status === "not_applicable" ? "left out" : c.weight}</td>
                      <td className="num py-2 pr-0!">
                        {c.status === "not_applicable" ? "—" : c.score.toFixed(1)}
                        {c.status === "missing" && <span className="sr-only"> (missing, scored 0)</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        );
      })}
    </div>
  );
}
