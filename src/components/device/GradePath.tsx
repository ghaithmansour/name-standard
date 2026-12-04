import type { ReactNode } from "react";
import { GradeMark, PassMark } from "@/components/hallmark/marks";
import { SampleNote } from "@/components/hallmark/ui";
import { EVIDENCE_TYPE_LABEL, GRADE_LABEL } from "@/engine/labels";
import type { EvaluationResult, EvidenceLevel, FrameworkDefinition, GateResult } from "@/engine/types";
import type { EvidenceRow } from "@/server/services/devices";
import { bandRange } from "./bands";

const RANK: Record<EvidenceLevel, number> = { none: 0, submitted: 1, manufacturer: 2, lab: 3 };

/** Join phrases as "a", "a and b", "a, b and c". */
function joinAnd(parts: ReactNode[]): ReactNode {
  return parts.map((p, i) => (
    <span key={i}>
      {i > 0 && (i === parts.length - 1 ? " and " : ", ")}
      {p}
    </span>
  ));
}

/** Engine wording for gate readings, with the singular fixed ("1 years" → "1 year"). */
const reading = (actual: string) => actual.replace(/^1 years$/, "1 year");

/** What has to change for the next grade, phrased as actions, from the failing gates and the framework's gate rules. */
function nextSteps(e: EvaluationResult, framework: FrameworkDefinition, evidence: EvidenceRow[]): ReactNode[] {
  const next = e.nextGrade;
  if (!next) return [];
  const defs = framework.grades.find((g) => g.key === next.grade)?.gates ?? [];
  const steps: ReactNode[] = [];
  if (next.pointsNeeded > 0) steps.push(<>raise the score by {next.pointsNeeded.toFixed(1)} points</>);
  // Evidence to act on, grouped by what has to happen to it.
  const todo: Record<"submit" | "submitVerify" | "verify" | "labVerify", ReactNode[]> = { submit: [], submitVerify: [], verify: [], labVerify: [] };
  const other: ReactNode[] = [];
  for (const gate of next.failingGates) {
    const def = defs.find((d) => d.label === gate.label && d.kind === gate.kind);
    if (def?.kind === "evidence") {
      for (const type of def.types) {
        const best = Math.max(0, ...evidence.filter((x) => x.type === type).map((x) => RANK[x.level]));
        if (best >= RANK[def.minLevel]) continue;
        const name = (
          <>
            the <b className="font-semibold text-ink">{EVIDENCE_TYPE_LABEL[type]}</b>
          </>
        );
        const bucket = best === 0 ? (def.minLevel === "submitted" ? "submit" : "submitVerify") : def.minLevel === "lab" ? "labVerify" : "verify";
        todo[bucket].push(name);
      }
    } else {
      other.push(
        <>
          meet “{gate.label}” (now {reading(gate.actual)})
        </>,
      );
    }
  }
  if (todo.verify.length) steps.push(<>verify {joinAnd(todo.verify)}</>);
  if (todo.labVerify.length) steps.push(<>have a lab verify {joinAnd(todo.labVerify)}</>);
  if (todo.submitVerify.length) steps.push(<>submit and verify {joinAnd(todo.submitVerify)}</>);
  if (todo.submit.length) steps.push(<>submit {joinAnd(todo.submit)}</>);
  return [...steps, ...other];
}

function GateRow({ label, actual, passed }: { label: string; actual: string; passed: boolean }) {
  return (
    <li data-passed={passed} className={`grid grid-cols-[16px_minmax(0,1fr)_auto] gap-2.5 py-[3px] ${passed ? "text-ink-2" : "text-copper"}`}>
      <PassMark passed={passed} />
      <span>{label}</span>
      <span className={`text-right tabular-nums ${passed ? "text-ink" : "font-semibold"}`}>{reading(actual)}</span>
    </li>
  );
}

/** Awarded grade with its reason, then the held-back requirements or the path to the next grade. */
export function GradePath({ evaluation: e, framework, evidence }: { evaluation: EvaluationResult; framework: FrameworkDefinition; evidence: EvidenceRow[] }) {
  const bands = framework.grades.map((g) => ({ key: g.key, minScore: g.minScore }));
  const lowestCertifiable = [...framework.grades].reverse().find((g) => g.certifiable);
  const awarded = GRADE_LABEL[e.awardedGrade];
  const band = GRADE_LABEL[e.scoreBand];
  const held = e.scoreBand !== e.awardedGrade;
  const failing = e.heldBackBy.find((h) => h.grade === e.scoreBand)?.gates.length ?? 0;

  let why: string;
  if (held) why = `The score reaches ${band}, but ${failing === 1 ? "one" : failing} ${band} requirement${failing === 1 ? " is" : "s are"} not met.`;
  else if (!e.certifiable && lowestCertifiable) why = `The score is below the ${GRADE_LABEL[lowestCertifiable.key]} range, which starts at ${lowestCertifiable.minScore}.`;
  else why = `The score is in the ${band} range (${bandRange(bands, e.scoreBand)}) and every ${band} requirement is met.`;

  const next = e.nextGrade;
  const target = next ? framework.grades.find((g) => g.key === next.grade) : undefined;
  const check = next ? e.checks.find((c) => c.grade === next.grade) : undefined;
  const steps = nextSteps(e, framework, evidence);
  const alsoHeld = e.heldBackBy.filter((h) => h.grade !== next?.grade).map((h) => GRADE_LABEL[h.grade]);
  const scoreGate: GateResult | null = target ? { label: `Score ${target.minScore} or more`, kind: "dimension_min", passed: e.total >= target.minScore, actual: e.total.toFixed(1), required: "" } : null;

  return (
    <>
      <div className="my-4 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 border-y border-pewter py-3.5">
        <GradeMark grade={e.awardedGrade} size="lg" />
        <div>
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-3">
            Awarded grade {framework.sample && <SampleNote />}
          </div>
          <div data-testid="awarded-grade" className="font-engrave text-[31px] leading-[1.1]">
            {awarded}
          </div>
          <p className="m-0 mt-0.5 text-[13.5px] text-ink-2">{why}</p>
        </div>
      </div>

      {next && target && check && scoreGate ? (
        <div className="grid grid-cols-[64px_minmax(0,1fr)] gap-3.5 max-[420px]:grid-cols-1 max-[420px]:gap-1.5">
          <div className="pt-0.5">
            <GradeMark grade={next.grade} size="md" state="ghost" />
          </div>
          <div>
            <h3 className="mt-0 mb-1.5 text-[17px]">{held ? `Held back from ${GRADE_LABEL[next.grade]}` : `Path to ${GRADE_LABEL[next.grade]}`}</h3>
            <ul aria-label={`Requirements for ${GRADE_LABEL[next.grade]}`} className="m-0 list-none p-0 text-[13.5px]">
              <GateRow label={scoreGate.label} actual={scoreGate.actual} passed={scoreGate.passed} />
              {check.gates.map((g) => (
                <GateRow key={g.label} label={g.label} actual={g.actual} passed={g.passed} />
              ))}
            </ul>
            {steps.length > 0 && steps.length < 3 && (
              <p className="mt-2 mb-0 text-[13.5px] text-ink-2">
                To reach {GRADE_LABEL[next.grade]}, {joinAnd(steps)}.
              </p>
            )}
            {steps.length >= 3 && (
              <div className="mt-2 text-[13.5px] text-ink-2">
                <p className="m-0">To reach {GRADE_LABEL[next.grade]}:</p>
                <ul className="m-0 mt-1 list-none p-0">
                  {steps.map((step, i) => (
                    <li key={i} className="relative pl-3.5 before:absolute before:top-[0.6em] before:left-0.5 before:size-[4px] before:rounded-full before:bg-ink-3">
                      {step}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {alsoHeld.length > 0 && <p className="mt-1.5 mb-0 text-[13px] text-ink-3">The score also reaches the {alsoHeld.join(" and ")} range; those requirements are checked next.</p>}
          </div>
        </div>
      ) : (
        !next && <p className="m-0 text-[13.5px] text-ink-2">{awarded} is the highest grade in the framework.</p>
      )}
    </>
  );
}
