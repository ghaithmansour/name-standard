import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { COMPARE_LIMIT, CompareError, type Comparison } from "@/engine/compare";
import { PageHeader } from "@/components/hallmark/ui";
import { CompareEmpty } from "@/components/compare/CompareEmpty";
import { CompareView } from "@/components/compare/CompareView";
import { DropFromTray } from "@/components/compare/DropFromTray";
import { TrayGate } from "@/components/compare/TrayGate";
import { pageDb } from "@/server/page-data";
import { compareBySlugs } from "@/server/services/analysis";
import { findArchived, listDevices } from "@/server/services/devices";
import { getActiveFramework } from "@/server/services/frameworks";

function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="m-0 rounded-md px-4 py-3 text-[14px] text-ink shadow-[inset_0_0_0_1px_rgba(168,95,51,0.6)] [background:rgba(168,95,51,0.08)]">
      {children}
    </p>
  );
}

export const metadata: Metadata = { title: "Compare" };

const quoted = (xs: string[]) => xs.map((x) => `“${x}”`).join(", ");

export default function ComparePage(props: PageProps<"/compare">) {
  return (
    <div className="grid gap-[22px]">
      <PageHeader
        title="Compare devices"
        lead="Up to four devices side by side on the same framework rows: score, grade, price, then each dimension with the specifications behind it."
      />
      <Suspense
        fallback={
          <div className="well flex min-h-[40vh] items-center justify-center" role="status">
            <span className="text-ink-3">Laying out the comparison…</span>
          </div>
        }
      >
        <CompareContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function CompareContent({ searchParams }: { searchParams: PageProps<"/compare">["searchParams"] }) {
  const sp = await searchParams;
  const db = await pageDb();
  const [devices, framework] = await Promise.all([listDevices(db), getActiveFramework(db)]);

  const raw = Array.isArray(sp.d) ? sp.d.join(",") : sp.d;
  if (raw === undefined) {
    return <TrayGate devices={devices.map((d) => ({ slug: d.slug, name: d.name }))} />;
  }

  const bySlug = new Map(devices.map((d) => [d.slug, d]));
  const requested = [...new Set(raw.split(",").map((s) => s.trim()).filter(Boolean))];
  // A visitor's tray or an old link may still hold a device staff have since archived.
  const withdrawn = await findArchived(db, requested.filter((s) => !bySlug.has(s)));
  const unknown = requested.filter((s) => !bySlug.has(s) && !withdrawn.some((d) => d.slug === s));
  const unevaluated = requested.filter((s) => bySlug.get(s)?.score === null);
  const usable = requested.filter((s) => bySlug.get(s)?.score != null);
  const slugs = usable.slice(0, COMPARE_LIMIT);
  const dropped = usable.slice(COMPARE_LIMIT);

  const notices: ReactNode[] = [];
  for (const d of withdrawn) notices.push(`${d.name} has been withdrawn from the catalogue, so it was left out of the comparison.`);
  if (unknown.length)
    notices.push(
      `No device matches ${quoted(unknown)}, so ${unknown.length === 1 ? "it was" : "they were"} left out. Check the link, or add devices from the catalogue.`,
    );
  if (unevaluated.length) notices.push(`${unevaluated.map((s) => bySlug.get(s)!.name).join(", ")} ${unevaluated.length === 1 ? "has" : "have"} not been evaluated yet, so cannot be compared.`);
  if (dropped.length) notices.push(`A comparison holds ${COMPARE_LIMIT} devices; ${dropped.map((s) => bySlug.get(s)!.name).join(", ")} ${dropped.length === 1 ? "was" : "were"} left out.`);

  let comparison: Comparison | null = null;
  if (slugs.length >= 2) {
    const base = typeof sp.base === "string" && slugs.includes(sp.base) ? sp.base : undefined;
    try {
      comparison = await compareBySlugs(db, slugs, base);
    } catch (e) {
      if (!(e instanceof CompareError)) throw e;
      notices.push(`These devices could not be compared: ${e.message}`);
    }
  }

  return (
    <>
      {withdrawn.length + unknown.length > 0 && <DropFromTray slugs={[...withdrawn.map((d) => d.slug), ...unknown]} />}
      {notices.map((n, i) => (
        <Notice key={i}>{n}</Notice>
      ))}
      {comparison ? (
        <CompareView
          comparison={comparison}
          columns={slugs.map((s) => {
            const d = bySlug.get(s)!;
            return { slug: s, name: d.name, vendor: d.vendor, priceUsd: d.priceUsd, grade: d.awardedGrade!, scoreBand: d.scoreBand! };
          })}
          addable={devices.filter((d) => d.score !== null && !slugs.includes(d.slug)).map((d) => ({ slug: d.slug, name: d.name }))}
          sample={framework.definition.sample}
        />
      ) : (
        <CompareEmpty only={slugs.length === 1 ? bySlug.get(slugs[0])!.name : null} />
      )}
    </>
  );
}
