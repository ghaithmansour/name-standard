import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DiscardDraft, StartDraft } from "@/components/admin/criteria/DraftActions";
import { PageHeader, SampleNote, SectionTitle, Well } from "@/components/hallmark/ui";
import { fmtDate } from "@/lib/format";
import { requireStaffPage } from "@/server/auth/page";
import { pageDb } from "@/server/page-data";
import { listFrameworks } from "@/server/services/criteria";

export const metadata: Metadata = { title: "Criteria" };

export default function CriteriaPage() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[22px]">
      <PageHeader title="Criteria" lead="The scoring criteria every device is graded against. Change them in a draft, preview what it would do to each device, then publish." />
      <Suspense
        fallback={
          <div className="well min-h-[320px]" role="status">
            <span className="text-ink-3">Reading the criteria versions…</span>
          </div>
        }
      >
        <CriteriaContent />
      </Suspense>
    </div>
  );
}

async function CriteriaContent() {
  await requireStaffPage();
  const all = await listFrameworks(await pageDb());
  const active = all.find((f) => f.status === "active");
  const draft = all.find((f) => f.status === "draft");
  const retired = all.filter((f) => f.status === "retired");

  return (
    <>
      <Well aria-label="Active version">
        <SectionTitle>Active version</SectionTitle>
        {active ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="m-0">
              <span className="text-[17px] text-ink">
                {active.name} <b className="font-semibold">v{active.version}</b>
              </span>{" "}
              <SampleNote />
              {active.publishedAt && <span className="block text-[13.5px] text-ink-3">Published {fmtDate(active.publishedAt)}</span>}
            </p>
            <Link href={`/admin/criteria/${encodeURIComponent(active.version)}`} className="btn btn-line">
              View<span className="sr-only"> v{active.version}</span>
            </Link>
          </div>
        ) : (
          <p className="m-0 text-ink-2">No version is active.</p>
        )}
      </Well>

      <Well aria-label="Draft">
        <SectionTitle>Draft</SectionTitle>
        {draft ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="m-0 text-[17px] text-ink">
              {draft.name} <b className="font-semibold">v{draft.version}</b>
              <span className="block text-[13.5px] text-ink-3">Not published. Nothing here affects any device until you publish it.</span>
            </p>
            <div className="flex flex-wrap gap-2.5">
              <Link href="/admin/criteria/draft" className="btn btn-plate">
                Open<span className="sr-only"> draft v{draft.version}</span>
              </Link>
              <DiscardDraft version={draft.version} />
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="m-0 max-w-[60ch] text-ink-2">There is no draft. Start one from the active version to change the criteria.</p>
            <StartDraft />
          </div>
        )}
      </Well>

      {retired.length > 0 && (
        <Well aria-label="Retired versions">
          <SectionTitle>Retired versions</SectionTitle>
          <div className="overflow-x-auto">
            <table className="ledger min-w-[420px]">
              <thead>
                <tr>
                  <th scope="col">Version</th>
                  <th scope="col">Name</th>
                  <th scope="col">Published</th>
                  <th scope="col">
                    <span className="sr-only">View</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {retired.map((f) => (
                  <tr key={f.id}>
                    <td>v{f.version}</td>
                    <td>{f.name}</td>
                    <td>{f.publishedAt ? fmtDate(f.publishedAt) : "—"}</td>
                    <td className="text-right">
                      <Link href={`/admin/criteria/${encodeURIComponent(f.version)}`} className="underline underline-offset-2">
                        View<span className="sr-only"> v{f.version}</span>
                      </Link>
                    </td>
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
