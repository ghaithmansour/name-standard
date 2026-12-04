import type { Metadata } from "next";
import { Suspense } from "react";
import { z } from "zod";
import { PageHeader } from "@/components/hallmark/ui";
import { formFromQuery, formFromStored } from "@/components/procure/initial";
import { ProcureWorkbench, type ProcureDeviceInfo } from "@/components/procure/ProcureWorkbench";
import { RecentAnalyses } from "@/components/procure/RecentAnalyses";
import { NotFoundError } from "@/server/errors";
import { pageDb } from "@/server/page-data";
import { getProcurementRequest, listProcurementRequests, type StoredProcurement } from "@/server/services/analysis";
import { listDevices } from "@/server/services/devices";

export const metadata: Metadata = { title: "Procure" };

type Query = PageProps<"/procure">["searchParams"];

export default function ProcurePage({ searchParams }: PageProps<"/procure">) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[22px]">
      <PageHeader
        title="Procure"
        lead="Size a purchase against a budget. Every device that meets the requirements is costed over the horizon, and the best value is named with the figures behind it."
      />
      <Suspense fallback={<WorkbenchPlaceholder />}>
        <ProcureContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/** Same footprint as the form and the results column, so nothing jumps when they arrive. */
function WorkbenchPlaceholder() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-[22px] min-[1100px]:grid-cols-[minmax(0,430px)_minmax(0,1fr)]" role="status">
      <div className="well min-h-[620px]">
        <span className="text-ink-3">Preparing the purchase form…</span>
      </div>
      <div className="well min-h-[300px] max-[1099px]:hidden" />
    </div>
  );
}

async function ProcureContent({ searchParams }: { searchParams: Query }) {
  const db = await pageDb();
  const query = await searchParams;
  const [devices, recent] = await Promise.all([listDevices(db), listProcurementRequests(db, 8)]);

  const id = typeof query.id === "string" && z.uuid().safeParse(query.id).success ? query.id : null;
  let stored: StoredProcurement | null = null;
  if (id) {
    try {
      stored = await getProcurementRequest(db, id);
    } catch (err) {
      if (!(err instanceof NotFoundError)) throw err;
    }
  }
  const fromQuery = formFromQuery(query);
  const initial = stored ? formFromStored(stored.request) : fromQuery.values;
  const info: Record<string, ProcureDeviceInfo> = Object.fromEntries(devices.map((d) => [d.slug, { name: d.name, vendor: d.vendor }]));
  const missing = typeof query.id === "string" && !stored;

  return (
    <>
      {missing && (
        <p className="mt-0 mb-5 rounded-[6px] px-4 py-3 text-[14px] text-copper shadow-[inset_0_0_0_1px_rgba(214,144,98,0.6)]" role="status">
          That saved analysis was not found; it may have been cleared by a demo reset. Start a new one below.
        </p>
      )}
      <ProcureWorkbench
        key={stored?.id ?? JSON.stringify(initial)}
        initial={initial}
        carried={!stored && fromQuery.carried}
        initialResult={stored ? { result: stored, request: stored.request } : null}
        devices={info}
        recent={<RecentAnalyses items={recent} currentId={stored?.id} />}
      />
    </>
  );
}
