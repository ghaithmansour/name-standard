import { CATEGORY_LABEL, GRADE_LABEL } from "@/engine/labels";
import type { DimensionDef, FrameworkDefinition } from "@/engine/types";
import { GradeMark } from "@/components/hallmark/marks";
import { criterionPoints, describeNormalizer, gateDetail, gradeRange, MISSING_POLICY_TEXT } from "./describe";

const listJoin = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** The eight stages from published specifications to a certificate, worded from the framework data. */
export function Pipeline({ f }: { f: FrameworkDefinition }) {
  const criteriaCount = f.dimensions.reduce((n, d) => n + d.criteria.length, 0);
  const gated = f.grades.filter((g) => g.gates.length > 0);
  const gateCount = gated.reduce((n, g) => n + g.gates.length, 0);
  const certifiable = f.grades.filter((g) => g.certifiable).map((g) => GRADE_LABEL[g.key]);
  const assessmentOnly = f.grades.filter((g) => !g.certifiable).map((g) => GRADE_LABEL[g.key]);
  const bands = [...f.grades].reverse().filter((g) => g.minScore > 0);
  const [, second, third] = f.grades;

  const steps = [
    { title: "Specifications", text: `The device’s published specifications and the evidence on file. ${MISSING_POLICY_TEXT[f.missingPolicy]}` },
    { title: "Criteria", text: `${criteriaCount} criteria each turn one specification into a score from 0 to 100.` },
    { title: "Dimensions", text: `Criteria are weighted into ${f.dimensions.length} dimension scores. A criterion that does not apply to a device type is left out and the rest rescale.` },
    { title: "Total", text: `Dimension scores are weighted into one total out of 100, using the dimension weights below.` },
    { title: "Score band", text: `The total alone places the device in a grade range: ${listJoin(bands.map((g) => `${GRADE_LABEL[g.key]} from ${g.minScore}`))}.` },
    { title: "Gates", text: `${listJoin(gated.map((g) => GRADE_LABEL[g.key]))} add requirements (${gateCount} in all), such as verified evidence. Every gate of a grade must pass.` },
    {
      title: "Awarded grade",
      text: second && third ? `The highest grade whose range is reached and whose gates all pass. A score in the ${GRADE_LABEL[second.key]} range can still be awarded ${GRADE_LABEL[third.key]}.` : "The highest grade whose range is reached and whose gates all pass.",
    },
    {
      title: "Certificate",
      text: `${listJoin(certifiable)} can be certified for ${f.certificateValidityMonths} months, sealed with a fingerprint.${assessmentOnly.length ? ` ${listJoin(assessmentOnly)} is an assessment only.` : ""}`,
    },
  ];

  return (
    <ol className="m-0 grid list-none gap-x-8 gap-y-5 p-0 min-[560px]:grid-flow-col min-[560px]:grid-cols-2 min-[560px]:grid-rows-4">
      {steps.map((s, i) => (
        <li key={s.title} className="relative grid grid-cols-[34px_1fr] content-start gap-x-3 before:absolute before:top-[36px] before:bottom-[-16px] before:left-[15px] before:w-px before:bg-pewter last:before:hidden min-[560px]:[&:nth-child(4)]:before:hidden">
          <span
            aria-hidden="true"
            className="row-span-2 flex size-[30px] items-center justify-center rounded-full font-engrave text-[16px] text-ink shadow-[inset_0_1px_3px_rgba(0,0,0,0.65),0_1px_0_rgba(255,255,255,0.08)]"
          >
            {i + 1}
          </span>
          <h3 className="m-0 text-[17px] leading-[1.25]">
            <span className="sr-only">Step {i + 1}: </span>
            {s.title}
          </h3>
          <p className="m-0 mt-1 text-[14px] leading-[1.5] text-ink-2">{s.text}</p>
        </li>
      ))}
    </ol>
  );
}

const PLATE = "[background:var(--brush),linear-gradient(180deg,#eef0f1,#c3c9ce_55%,#a3abb2)]";

/** Dimension weights as one groove holding five brushed plates, each as wide as its weight. */
export function WeightBar({ dimensions }: { dimensions: DimensionDef[] }) {
  const cols = { gridTemplateColumns: dimensions.map((d) => `${d.weight}fr`).join(" ") };
  return (
    <div>
      <div
        aria-hidden="true"
        className="grid h-[34px] gap-[3px] rounded-[7px] bg-black/35 p-[3px] shadow-[inset_0_2px_4px_rgba(0,0,0,0.7),0_1px_0_rgba(255,255,255,0.07)]"
        style={cols}
      >
        {dimensions.map((d) => (
          <a
            key={d.key}
            href={`#dim-${d.key}`}
            tabIndex={-1}
            className={`flex items-center justify-center rounded-[4px] font-engrave text-[15px] text-[#262c30] no-underline shadow-[inset_0_1px_0_rgba(255,255,255,0.7),inset_0_-1px_0_rgba(0,0,0,0.2)] [text-shadow:0_1px_0_rgba(255,255,255,0.6)] hover:brightness-105 ${PLATE}`}
          >
            {d.weight}
          </a>
        ))}
      </div>
      <ol aria-label="Dimension weights" className="m-0 mt-3 grid list-none gap-x-[3px] gap-y-1.5 p-0 max-[759px]:!grid-cols-1" style={cols}>
        {dimensions.map((d) => (
          <li key={d.key} className="min-w-0 px-1 max-[759px]:flex max-[759px]:items-baseline max-[759px]:justify-between max-[759px]:border-b max-[759px]:border-pewter max-[759px]:px-0 max-[759px]:pb-1.5">
            <a href={`#dim-${d.key}`} className="text-[14px] text-ink no-underline hover:underline">
              {d.label}
            </a>
            <span className="block font-engrave text-[22px] leading-tight text-ink max-[759px]:inline max-[759px]:text-[19px]">
              {d.weight}%<span className="sr-only"> of the total</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** One dimension's criteria: what is read, how much it counts, and how the value maps to 0–100. */
export function CriteriaTable({ d }: { d: DimensionDef }) {
  const sum = d.criteria.reduce((n, c) => n + c.weight, 0);
  return (
    <table className="ledger">
      <thead>
        <tr>
          <th scope="col">Criterion</th>
          <th scope="col" className="num hidden min-[640px]:table-cell">
            Weight in dimension
          </th>
          <th scope="col" className="num">
            Up to
            <span className="sr-only"> points of the total</span>
          </th>
          <th scope="col" className="pl-4">
            How the value scores
          </th>
        </tr>
      </thead>
      <tbody>
        {d.criteria.map((c) => {
          const m = describeNormalizer(c.normalizer, c.unit);
          return (
            <tr key={c.key}>
              <td className="align-top">
                <span className="block text-ink">{c.label}</span>
                <span className="mono text-ink-3">{String(c.field)}</span>
                {c.appliesTo && <span className="mt-0.5 block text-[12.5px] text-ink-3">Only for {listJoin(c.appliesTo.map((k) => CATEGORY_LABEL[k]))}</span>}
              </td>
              <td className="num hidden align-top text-ink-2 min-[640px]:table-cell">{Math.round((c.weight / sum) * 100)}%</td>
              <td className="num align-top">
                <span className="font-engrave text-[17px]">{criterionPoints(d.weight, c.weight, sum)}</span>
                <span className="sr-only"> points</span>
              </td>
              <td className="pl-4 align-top text-[13.5px] text-ink-2">
                {m.text}
                {m.scale && (
                  <ul className="m-0 flex list-none flex-wrap gap-x-3 gap-y-0.5 p-0">
                    {m.scale.map((s) => (
                      <li key={s.label} className="whitespace-nowrap">
                        {s.label} <b className="font-semibold text-ink">{s.score}</b>
                      </li>
                    ))}
                    <li className="text-ink-3">anything else 0</li>
                  </ul>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Grades from highest to lowest with their ranges, certificate status and gates. */
export function GradeList({ f }: { f: FrameworkDefinition }) {
  return (
    <ol aria-label="Grades, highest first" className="m-0 grid list-none gap-0 p-0">
      {f.grades.map((g, i) => (
        <li key={g.key} data-testid={`grade-row-${g.key}`} className="grid grid-cols-[60px_1fr] gap-x-4 border-t border-pewter py-4 first:border-t-0 first:pt-1">
          <div className="pt-1">
            <GradeMark grade={g.key} size="md" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <h3 className="m-0 text-[20px]">{GRADE_LABEL[g.key]}</h3>
              <span className="font-engrave text-[16px] text-ink-2">{gradeRange(f, i)}</span>
              <span className="ml-auto text-[12.5px] text-ink-3">{g.certifiable ? "Can be certified" : "Assessment only"}</span>
            </div>
            {g.gates.length === 0 ? (
              <p className="m-0 mt-1 text-[13.5px] text-ink-2">No requirements beyond the score.</p>
            ) : (
              <ul className="m-0 mt-1.5 grid list-none gap-1 p-0" aria-label={`${GRADE_LABEL[g.key]} requirements`}>
                {g.gates.map((gate) => {
                  const detail = gateDetail(gate);
                  return (
                    <li key={gate.label} className="grid grid-cols-[12px_1fr] gap-2 text-[13.5px]">
                      <span aria-hidden="true" className="mt-[7px] h-[6px] w-[6px] rotate-45 bg-ink-3" />
                      <span>
                        <span className="text-ink">{gate.label}</span>
                        {detail && <span className="block text-[12.5px] text-ink-3">{detail}</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
