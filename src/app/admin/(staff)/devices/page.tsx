import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { GradeMark } from "@/components/hallmark/marks";
import { EmptyState, PageHeader, SampleNote, Well } from "@/components/hallmark/ui";
import { CATEGORY_LABEL, GRADE_LABEL } from "@/engine/labels";
import { fmtScore } from "@/lib/format";
import { requireStaffPage } from "@/server/auth/page";
import { pageDb } from "@/server/page-data";
import { listCatalogue } from "@/server/services/catalogue";

export const metadata: Metadata = { title: "Devices" };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function AdminDevicesPage(props: PageProps<"/admin/devices">) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[22px]">
      <PageHeader
        title="Devices"
        lead="Every device in the catalogue. Open one to manage its evidence and hallmark, or add a new device."
        actions={
          <Link href="/admin/devices/new" className="btn btn-plate">
            New device
          </Link>
        }
      />
      <Suspense
        fallback={
          <div className="well min-h-[320px]" role="status">
            <span className="text-ink-3">Reading the catalogue…</span>
          </div>
        }
      >
        <DevicesContent {...props} />
      </Suspense>
    </div>
  );
}

async function DevicesContent({ searchParams }: PageProps<"/admin/devices">) {
  await requireStaffPage();
  const sp = await searchParams;
  const q = first(sp.q).trim().slice(0, 100);
  const archived = first(sp.archived) === "1";
  const devices = await listCatalogue(await pageDb(), { includeArchived: archived, q: q || undefined });

  return (
    <>
      <Well aria-label="Find a device">
        <form method="get" action="/admin/devices" role="search" className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <div className="min-w-[220px] flex-1">
            <label htmlFor="device-search" className="label">
              Search devices
            </label>
            <input id="device-search" name="q" type="search" defaultValue={q} className="field max-[759px]:text-[16px]" placeholder="Name, maker or processor" />
          </div>
          <label className="flex min-h-[36px] items-center gap-2 text-[14px] text-ink-2">
            <input type="checkbox" name="archived" value="1" defaultChecked={archived} className="size-4" />
            Show archived
          </label>
          <button type="submit" className="btn btn-line">
            Search
          </button>
        </form>
      </Well>

      {devices.length === 0 ? (
        <EmptyState title="No devices found" body={q ? `Nothing matches “${q}”. Check the spelling or clear the search.` : "The catalogue is empty. Add the first device."} />
      ) : (
        <Well aria-label="Devices">
          <p className="mt-0 mb-3 text-[13.5px] text-ink-2" role="status">
            {devices.length} {devices.length === 1 ? "device" : "devices"}
            {q && <> matching “{q}”</>}
          </p>
          <div className="overflow-x-auto">
            <table className="ledger min-w-[760px]">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Maker</th>
                  <th scope="col">Category</th>
                  <th scope="col" className="num">
                    Score
                  </th>
                  <th scope="col">Grade</th>
                  <th scope="col">Certificate</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {devices.map((d) => (
                  <tr key={d.slug} className={d.archived ? "text-ink-3" : undefined}>
                    <td>
                      <Link href={`/admin/devices/${d.slug}`} className="text-ink underline decoration-[rgba(18,58,51,0.4)] underline-offset-2 hover:decoration-current">
                        {d.name}
                      </Link>
                    </td>
                    <td>{d.vendor}</td>
                    <td>{CATEGORY_LABEL[d.category]}</td>
                    <td className="num">{fmtScore(d.score)}</td>
                    <td>
                      {d.awardedGrade ? (
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <GradeMark grade={d.awardedGrade} size="sm" />
                          {GRADE_LABEL[d.awardedGrade]}
                        </span>
                      ) : (
                        <span className="text-ink-3">Not graded</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap">{d.certificateCode ?? <span className="text-ink-3">None</span>}</td>
                    <td>{d.archived ? <SampleNote>Archived</SampleNote> : <span className="text-ink-2">In catalogue</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Well>
      )}
    </>
  );
}
