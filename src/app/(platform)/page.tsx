import Link from "next/link";
import { GRADE_LABEL } from "@/engine/labels";
import { GRADE_ORDER } from "@/engine/types";
import { fmtScore, lowerFirst } from "@/lib/format";
import { GradeMark } from "@/components/hallmark/marks";
import { SampleNote, SectionTitle, Well } from "@/components/hallmark/ui";
import { ResetDemo } from "@/components/shell/ResetDemo";
import { pageDb } from "@/server/page-data";
import { getDashboard } from "@/server/services/dashboard";
import { getDevice, listDevices } from "@/server/services/devices";

const DEMO_PATH = [
  { href: "/devices/hp-elitebook-x-g1a-14", text: "Open the HP EliteBook X G1a evaluation: 84.2 is in the Gold range, but Silver is awarded." },
  { href: "/devices/hp-elitebook-x-g1a-14#evidence", text: "Verify its pending NPU benchmark and watch the grade change to Gold." },
  { href: "/devices/hp-elitebook-x-g1a-14#hallmark", text: "Issue the certificate; the hallmark is struck." },
  { href: "/verify", text: "Check the certificate publicly by code or QR." },
  { href: "/compare?d=hp-elitebook-x-g1a-14,lenovo-thinkpad-p14s-gen6-amd,apple-macbook-pro-14-m4-pro,dell-latitude-7455", text: "Compare it with three rivals." },
  { href: "/decide", text: "Get a recommendation for a government profile." },
  { href: "/procure", text: "Size a purchase against a budget and download the report." },
];

const time = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function OverviewPage() {
  const db = await pageDb();
  const [d, devices] = await Promise.all([getDashboard(db), listDevices(db)]);
  const heldSummaries = devices.filter((x) => x.scoreBand && x.awardedGrade && x.scoreBand !== x.awardedGrade);
  const held = (await Promise.all(heldSummaries.map((x) => getDevice(db, x.slug)))).filter((x) => x !== null);
  const maxCount = Math.max(1, ...Object.values(d.gradeDistribution));

  const readings = [
    { id: "devices", value: d.deviceCount, label: "AI devices in the catalogue", href: "/devices" },
    { id: "evaluated", value: d.evaluatedCount, label: "evaluated against the framework", href: "/evaluate" },
    { id: "certificates", value: d.activeCertificates, label: "active certificates", href: "/certify" },
    { id: "held", value: d.heldBackCount, label: "held below their score band", href: "#held" },
  ];

  return (
    <div className="grid gap-[22px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-[70ch]">
          <h1 className="text-[38px] leading-[1.08]">AI device intelligence</h1>
          <p className="mt-2 mb-0 text-[15.5px] text-ink-2">
            Every device is measured against the {d.framework.name} v{d.framework.version}. A grade is awarded only when the score reaches its range and the evidence and requirements behind it hold.
          </p>
        </div>
        <Link href="/evaluate" className="flex items-center gap-3 rounded-md px-4 py-3 no-underline shadow-[inset_0_0_0_1px_rgba(206,216,211,0.3)] hover:shadow-[inset_0_0_0_1px_rgba(236,232,222,0.6)]">
          <span className="font-engrave text-[20px]">
            {d.framework.code} v{d.framework.version}
          </span>
          <span className="text-[12.5px] text-ink-3">
            checksum <span className="mono">{d.framework.checksum.slice(0, 12)}…</span>
          </span>
          {d.framework.sample && <SampleNote />}
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-[22px] min-[1100px]:grid-cols-4">
        {readings.map((r) => (
          <Link key={r.id} href={r.href} data-testid={`reading-${r.id}`} className="well block no-underline hover:[&_span.v]:text-white">
            <span className="v block font-engrave text-[56px] leading-none tracking-[-0.02em] [text-shadow:0_-1px_0_rgba(0,0,0,0.55),0_1px_0_rgba(255,255,255,0.12)]">{r.value}</span>
            <span className="mt-2 block text-[14px] text-ink-2">{r.label}</span>
          </Link>
        ))}
      </div>

      <div className="grid gap-[22px] min-[1100px]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Well aria-labelledby="dist-title">
          <SectionTitle note="awarded grades across the catalogue">
            <span id="dist-title">Assay tray</span>
          </SectionTitle>
          <ul className="m-0 grid list-none gap-3 p-0">
            {GRADE_ORDER.map((g) => {
              const n = d.gradeDistribution[g];
              return (
                <li key={g}>
                  <Link href={`/devices?grade=${g}`} aria-label={`${GRADE_LABEL[g]}: ${n} device${n === 1 ? "" : "s"}`} className="grid grid-cols-[60px_110px_1fr_40px] items-center gap-3 no-underline">
                    <GradeMark grade={g} size="md" />
                    <span className="font-engrave text-[19px]">{GRADE_LABEL[g]}</span>
                    <span className="bar h-[16px]! rounded-[4px]!">
                      <i className={`metal-${g} rounded-[4px]!`} style={{ width: `${Math.max(n ? 6 : 0, (n / maxCount) * 100)}%` }} />
                    </span>
                    <span className="text-right font-engrave text-[22px]">{n}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 mb-0 text-[13px] text-ink-3">Average score {fmtScore(d.averageScore)}. Basic is an assessment only; Standard and above can be certified.</p>
        </Well>

        <Well id="held" role="region" aria-label="Held below their score band">
          <SectionTitle note="waiting on evidence or requirements">Held below their score band</SectionTitle>
          {held.length === 0 ? (
            <p className="m-0 text-ink-2">Every device is graded at its score band.</p>
          ) : (
            <ul className="m-0 grid list-none gap-4 p-0">
              {held.map((x) => {
                const e = x.evaluation!;
                const top = e.heldBackBy[0];
                return (
                  <li key={x.slug} className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                    <div className="row-span-2 flex items-center gap-1.5">
                      <GradeMark grade={e.awardedGrade} size="md" />
                      <GradeMark grade={top.grade} size="sm" state="ghost" />
                    </div>
                    <Link href={`/devices/${x.slug}`} className="font-engrave text-[19px] no-underline hover:underline">
                      {x.name}
                    </Link>
                    <p className="m-0 text-[14px] text-ink-2">
                      Score {fmtScore(e.total)} is in the {GRADE_LABEL[e.scoreBand]} range; awarded {GRADE_LABEL[e.awardedGrade]}. Held back by{" "}
                      <span className="text-copper">{top.gates.map((g) => lowerFirst(g.label)).join(", ")}</span>.
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Well>
      </div>

      <div className="grid gap-[22px] min-[1100px]:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <Well aria-labelledby="path-title">
          <SectionTitle note="about five minutes">
            <span id="path-title">Demonstration path</span>
          </SectionTitle>
          <ol className="m-0 grid list-none gap-2.5 p-0 [counter-reset:step]">
            {DEMO_PATH.map((s) => (
              <li key={s.text} className="grid grid-cols-[28px_1fr] gap-2 [counter-increment:step] before:font-engrave before:text-[18px] before:text-ink-3 before:content-[counter(step)]">
                <Link href={s.href} className="text-[14.5px] text-ink no-underline hover:underline">
                  {s.text}
                </Link>
              </li>
            ))}
          </ol>
          <div className="mt-5 border-t border-pewter pt-4">
            <ResetDemo />
          </div>
        </Well>

        <Well aria-labelledby="act-title">
          <SectionTitle>
            <span id="act-title">Recent activity</span>
          </SectionTitle>
          <table className="ledger">
            <thead>
              <tr>
                <th scope="col" className="w-[130px]">
                  When
                </th>
                <th scope="col">What happened</th>
              </tr>
            </thead>
            <tbody>
              {d.recentActivity.slice(0, 8).map((a, i) => (
                <tr key={i}>
                  <td className="text-[13px] whitespace-nowrap text-ink-3">{time(a.at)}</td>
                  <td className="text-[14px]">{a.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Well>
      </div>
    </div>
  );
}
