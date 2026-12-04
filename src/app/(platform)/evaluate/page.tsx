import Link from "next/link";
import { Suspense } from "react";
import { GRADE_LABEL } from "@/engine/labels";
import { fmtScore } from "@/lib/format";
import { GradeMark } from "@/components/hallmark/marks";
import { SampleNote, SectionTitle, Well } from "@/components/hallmark/ui";
import { CriteriaTable, GradeList, Pipeline, WeightBar } from "@/components/evaluate/Framework";
import { recentEvaluations } from "@/components/evaluate/queries";
import { RunEvaluation } from "@/components/evaluate/RunEvaluation";
import { pageDb } from "@/server/page-data";
import { listDevices } from "@/server/services/devices";
import { getActiveFramework } from "@/server/services/frameworks";

const time = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function Fallback({ label, className = "" }: { label: string; className?: string }) {
  return (
    <div className={`well flex items-center justify-center ${className}`} role="status">
      <span className="text-ink-3">{label}</span>
    </div>
  );
}

async function FrameworkPlaque() {
  const framework = await getActiveFramework(await pageDb());
  const f = framework.definition;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md px-4 py-3 shadow-[inset_0_0_0_1px_rgba(206,216,211,0.3)]">
      <span className="font-engrave text-[20px]">
        {f.code} v{f.version}
      </span>
      <span className="text-[12.5px] text-ink-3">
        checksum <span className="mono" title={framework.checksum}>{framework.checksum.slice(0, 12)}…</span>
      </span>
      {f.sample && <SampleNote />}
    </div>
  );
}

export default function EvaluatePage() {
  return (
    <div className="grid gap-[22px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-[72ch]">
          <h1 className="text-[34px] leading-[1.1]">Evaluation engine</h1>
          <p className="mt-1.5 mb-0 text-[15px] text-ink-2">
            How a device’s specifications become a score, a grade and a certificate. Every rule on this page is read from the published framework, so it always matches what the engine applies.
          </p>
          <p className="mt-2 mb-0 flex flex-wrap gap-x-4 gap-y-1 text-[13.5px]">
            <a href="#weights" className="text-ink-2 hover:text-ink">
              Dimension weights
            </a>
            <a href="#criteria" className="text-ink-2 hover:text-ink">
              Criteria
            </a>
            <a href="#grades" className="text-ink-2 hover:text-ink">
              Grades and requirements
            </a>
          </p>
        </div>
        <Suspense fallback={<div className="h-[52px] w-[360px] max-w-full" />}>
          <FrameworkPlaque />
        </Suspense>
      </div>
      <Suspense fallback={<Fallback label="Reading the framework…" className="min-h-[40vh]" />}>
        <EvaluateContent />
      </Suspense>
    </div>
  );
}

async function EvaluateContent() {
  const db = await pageDb();
  const [framework, devices, recent] = await Promise.all([getActiveFramework(db), listDevices(db), recentEvaluations(db, 4)]);
  const f = framework.definition;
  const frameworkLabel = `${f.code} v${f.version}`;

  return (
    <>
      <div className="grid gap-[22px] min-[1100px]:grid-cols-[minmax(0,1fr)_minmax(380px,460px)]">
        <Well aria-labelledby="pipeline-title" className="min-w-0">
          <SectionTitle note="from specifications to certificate">
            <span id="pipeline-title">How a grade is reached</span>
          </SectionTitle>
          <Pipeline f={f} />
        </Well>

        <Well aria-labelledby="run-title" className="order-first min-w-0 min-[1100px]:order-none">
          <SectionTitle>
            <span id="run-title">Run an evaluation</span>
          </SectionTitle>
          <RunEvaluation frameworkLabel={frameworkLabel} devices={devices.map((d) => ({ slug: d.slug, name: d.name, score: d.score, grade: d.awardedGrade }))} />

          <h3 className="mt-6 mb-2 text-[17px]">Recent evaluations</h3>
          {recent.length === 0 ? (
            <p className="m-0 text-[14px] text-ink-2">No evaluations have been run yet.</p>
          ) : (
            <table className="ledger">
              <caption className="sr-only">Recent evaluations, newest first</caption>
              <thead>
                <tr>
                  <th scope="col">Device</th>
                  <th scope="col" className="num">
                    Score
                  </th>
                  <th scope="col">
                    <span className="sr-only">Awarded grade</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {recent.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/devices/${r.slug}`} className="text-[14px] text-ink no-underline hover:underline">
                        {r.name}
                      </Link>
                      <span className="block text-[12.5px] text-ink-3">
                        {time(r.createdAt)}
                        {r.status === "superseded" ? " · replaced by a later run" : ""}
                        {r.scoreBand !== r.awardedGrade ? <span className="text-copper"> · {GRADE_LABEL[r.scoreBand]} range, held back</span> : null}
                      </span>
                    </td>
                    <td className="num font-engrave text-[18px]">{fmtScore(r.total)}</td>
                    <td className="w-[44px] pr-0!">
                      <GradeMark grade={r.awardedGrade} size="sm" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Well>
      </div>

      <Well id="weights" aria-labelledby="weights-title" className="scroll-mt-4">
        <SectionTitle note="share of the total score">
          <span id="weights-title">Dimension weights</span>
        </SectionTitle>
        <WeightBar dimensions={f.dimensions} />
      </Well>

      <div className="grid items-start gap-[22px] min-[1100px]:grid-cols-[minmax(0,1fr)_minmax(380px,460px)]">
        <div id="criteria" className="grid min-w-0 scroll-mt-4 gap-[22px]">
          {f.dimensions.map((d) => (
            <Well key={d.key} id={`dim-${d.key}`} aria-label={`${d.label} criteria`} className="scroll-mt-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 className="m-0 text-[21px]">{d.label}</h2>
                <p className="m-0 text-[13px] text-ink-3">
                  <span className="font-engrave text-[17px] text-ink">{d.weight}%</span> of the total · {d.criteria.length} criteria
                </p>
              </div>
              <CriteriaTable d={d} />
            </Well>
          ))}
          <p className="m-0 px-1 text-[13px] text-ink-3">
            Values beyond a range are held at 0 or 100. Each dimension score is the weighted average of its criteria; “Up to” is the most a criterion can add to the total of 100.
          </p>
        </div>

        <Well id="grades" aria-labelledby="grades-title" className="min-w-0 scroll-mt-4">
          <SectionTitle note="ranges and gates">
            <span id="grades-title">Grades and requirements</span>
          </SectionTitle>
          <GradeList f={f} />
          <p className="mt-3 mb-0 text-[13px] text-ink-3">
            A device is awarded the highest grade whose range its score reaches and whose requirements all pass; otherwise it drops to the next grade it fully meets.
          </p>
        </Well>
      </div>
    </>
  );
}
