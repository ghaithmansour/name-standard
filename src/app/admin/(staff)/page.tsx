import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActivityLedger } from "@/components/admin/ActivityLedger";
import { DemoReset } from "@/components/admin/DemoReset";
import { getOverviewCounts, listActivity } from "@/components/admin/queries";
import { PageHeader, SectionTitle, Well } from "@/components/hallmark/ui";
import { requireStaffPage } from "@/server/auth/page";
import { pageDb } from "@/server/page-data";

export const metadata: Metadata = { title: "Overview" };

export default function AdminOverviewPage() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[22px]">
      <PageHeader title="Overview" lead="What needs attention in the catalogue, criteria and certificates, and what changed most recently." />
      <Suspense
        fallback={
          <div className="well min-h-[320px]" role="status">
            <span className="text-ink-3">Reading the catalogue and activity…</span>
          </div>
        }
      >
        <OverviewContent />
      </Suspense>
    </div>
  );
}

async function OverviewContent() {
  await requireStaffPage();
  const db = await pageDb();
  const [counts, activity] = await Promise.all([getOverviewCounts(db), listActivity(db, 10)]);
  const readings = [
    { id: "devices", value: counts.inCatalogue, label: "devices in the catalogue" },
    { id: "archived", value: counts.archived, label: "archived devices" },
    { id: "evidence", value: counts.awaitingDecision, label: "evidence items awaiting a decision" },
    { id: "certificates", value: counts.activeCertificates, label: "active certificates" },
  ];

  return (
    <>
      <dl className="m-0 grid grid-cols-2 gap-[22px] min-[1100px]:grid-cols-4">
        {readings.map((r) => (
          <div key={r.id} data-testid={`count-${r.id}`} className="well flex flex-col-reverse justify-end gap-2">
            <dt className="text-[14px] text-ink-2">{r.label}</dt>
            <dd className="m-0 font-engrave text-[44px] leading-none">{r.value}</dd>
          </div>
        ))}
      </dl>

      <Well aria-labelledby="criteria-title">
        <SectionTitle>
          <span id="criteria-title">Criteria</span>
        </SectionTitle>
        <p className="m-0 text-[14.5px] text-ink-2">
          {counts.hasDraft ? "A draft of the next criteria version is in progress. " : "There is no criteria draft. "}
          <Link href="/admin/criteria" className="text-ink">
            {counts.hasDraft ? "Open the draft" : "Go to criteria"}
          </Link>
        </p>
      </Well>

      <Well aria-labelledby="recent-title">
        <SectionTitle>
          <span id="recent-title">Recent activity</span>
        </SectionTitle>
        {activity.length === 0 ? (
          <p className="m-0 text-[14.5px] text-ink-2">Nothing has happened yet.</p>
        ) : (
          <>
            <ActivityLedger entries={activity} />
            <p className="mt-4 mb-0 text-[13.5px]">
              <Link href="/admin/activity" className="text-ink">
                See the last 100 entries
              </Link>
            </p>
          </>
        )}
      </Well>

      {process.env.ALLOW_DEMO_RESET === "1" && (
        <Well aria-labelledby="demo-title">
          <SectionTitle>
            <span id="demo-title">Demo data</span>
          </SectionTitle>
          <p className="mt-0 mb-4 text-[14px] text-ink-2">Return the site to its starting state between demonstrations.</p>
          <DemoReset />
        </Well>
      )}
    </>
  );
}
