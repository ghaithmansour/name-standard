import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { bandRange } from "@/components/device/bands";
import { DeviceCard } from "@/components/devices/DeviceCard";
import { FilterBar } from "@/components/devices/FilterBar";
import { GradeMark } from "@/components/hallmark/marks";
import { SampleNote } from "@/components/hallmark/ui";
import { CATEGORY_LABEL, GRADE_LABEL } from "@/engine/labels";
import { GRADE_ORDER, type DeviceCategory, type GradeKey } from "@/engine/types";
import { gradeBands, pageDb } from "@/server/page-data";
import { getDevice, listDevices, type DeviceSummary } from "@/server/services/devices";

export const metadata: Metadata = { title: "Devices" };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

async function DevicesContent({ searchParams }: PageProps<"/devices">) {
  const sp = await searchParams;
  const rawCategory = first(sp.category);
  const rawGrade = first(sp.grade);
  const category = rawCategory in CATEGORY_LABEL ? (rawCategory as DeviceCategory) : undefined;
  const grade = (GRADE_ORDER as string[]).includes(rawGrade) ? (rawGrade as GradeKey) : undefined;
  const q = first(sp.q).trim().slice(0, 100);

  const db = await pageDb();
  const [{ framework, bands }, devices, all] = await Promise.all([gradeBands(db), listDevices(db, { category, grade, q: q || undefined }), listDevices(db)]);

  // Held-back devices also show which requirement holds them back.
  const held = devices.filter((d) => d.scoreBand && d.awardedGrade && d.scoreBand !== d.awardedGrade);
  const heldDetails = await Promise.all(held.map((d) => getDevice(db, d.slug)));
  const heldBy = new Map(heldDetails.filter((x) => x?.evaluation).map((x) => [x!.slug, x!.evaluation!.heldBackBy[0]?.gates.map((g) => g.label) ?? []]));

  const groups: { key: GradeKey | "none"; devices: DeviceSummary[] }[] = [
    ...GRADE_ORDER.map((g) => ({ key: g as GradeKey | "none", devices: devices.filter((d) => d.awardedGrade === g) })),
    { key: "none" as const, devices: devices.filter((d) => d.awardedGrade === null) },
  ]
    .filter((g) => g.devices.length > 0)
    .map((g) => ({ ...g, devices: [...g.devices].sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || a.name.localeCompare(b.name)) }));

  const certifiable = new Set(framework.definition.grades.filter((g) => g.certifiable).map((g) => g.key));
  const filters = [q &&`matching “${q}”`, category && CATEGORY_LABEL[category], grade && `awarded ${GRADE_LABEL[grade]}`].filter(Boolean);
  let index = 0;

  return (
    <div className="grid gap-[22px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-[70ch]">
          <h1 className="text-[38px] leading-[1.08]">Devices</h1>
          <p className="mt-2 mb-0 text-[15.5px] text-ink-2">
            The specimen tray: {plural(all.length, "AI device")} measured against the {framework.definition.name} v{framework.version}, laid out by the grade each was awarded. Open a device to see how its score
            and grade were reached.
          </p>
        </div>
        {framework.definition.sample && <SampleNote />}
      </div>

      <FilterBar q={q} category={category} grade={grade} />

      <p className="m-0 -mb-1 text-[14px] text-ink-2" role="status">
        Showing <span className="text-ink">{devices.length}</span> of {plural(all.length, "device")}
        {filters.length > 0 && <> · {filters.join(" · ")}</>}
      </p>

      <section aria-label="Device catalogue" className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,318px),1fr))]">
        {groups.length === 0 ? (
          <div className="well col-span-full flex flex-col items-start gap-2 py-8">
            <h2 className="text-[21px]">No devices match</h2>
            <p className="m-0 max-w-[60ch] text-ink-2">
              Nothing in the catalogue matches {filters.join(", ")}. Try a maker or processor name such as “Ryzen” or “Snapdragon”, or clear the filters to see every device.
            </p>
            <Link href="/devices" className="btn btn-line mt-2">
              Clear filters
            </Link>
          </div>
        ) : (
          // Each grade opens with a plaque in the same tray grid, so short groups don't leave empty rows.
          groups.map((g) => (
            <section key={g.key} aria-labelledby={`tray-${g.key}`} className="contents">
              <div className="relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-1 overflow-hidden rounded-[8px] py-3.5 pr-[18px] pl-[26px] shadow-[inset_0_0_0_1px_rgba(206,216,211,0.17)] min-[760px]:flex min-[760px]:min-h-[150px] min-[760px]:flex-col min-[760px]:items-stretch min-[760px]:justify-end min-[760px]:py-[18px]">
                {g.key !== "none" && <span aria-hidden="true" className={`metal-${g.key} absolute inset-y-0 left-0 w-[6px]`} />}
                {g.key !== "none" && (
                  <span aria-hidden="true" className="row-span-2 flex min-[760px]:mb-auto">
                    <GradeMark grade={g.key} size="lg" />
                  </span>
                )}
                <h2 id={`tray-${g.key}`} className="m-0 self-end text-[29px] leading-none min-[760px]:mt-3 min-[760px]:self-auto">
                  {g.key === "none" ? "Not yet evaluated" : GRADE_LABEL[g.key]}
                </h2>
                <p className="m-0 self-start text-[13.5px] text-ink-2 min-[760px]:self-auto">
                  {g.key !== "none" && <>Score {bandRange(bands, g.key)} · </>}
                  {plural(g.devices.length, "device")}
                  {g.key !== "none" && !certifiable.has(g.key) && <span className="block text-ink-3">Assessment only, no certificate</span>}
                </p>
              </div>
              <ul className="contents">
                {g.devices.map((d) => (
                  <li key={d.slug} className="list-none">
                    <DeviceCard device={d} index={index++} heldBackBy={heldBy.get(d.slug)} />
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </section>
    </div>
  );
}

/** Streams the data-dependent content so navigation shows a placeholder immediately. */
export default function Page(props: PageProps<"/devices">) {
  return (
    <Suspense fallback={<div className="well flex min-h-[40vh] items-center justify-center" role="status"><span className="text-ink-3">Opening the specimen tray…</span></div>}>
      <DevicesContent {...props} />
    </Suspense>
  );
}
