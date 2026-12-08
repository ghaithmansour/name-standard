import type { Metadata } from "next";
import { Suspense } from "react";
import { ActivityLedger } from "@/components/admin/ActivityLedger";
import { listActivity } from "@/components/admin/queries";
import { EmptyState, PageHeader, Well } from "@/components/hallmark/ui";
import { requireStaffPage } from "@/server/auth/page";
import { pageDb } from "@/server/page-data";

export const metadata: Metadata = { title: "Activity" };

export default function ActivityPage() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[22px]">
      <PageHeader title="Activity" lead="The last 100 changes and sign-ins, newest first, with who made them." />
      <Suspense
        fallback={
          <div className="well min-h-[320px]" role="status">
            <span className="text-ink-3">Reading the activity log…</span>
          </div>
        }
      >
        <ActivityContent />
      </Suspense>
    </div>
  );
}

async function ActivityContent() {
  await requireStaffPage();
  const entries = await listActivity(await pageDb(), 100);
  if (entries.length === 0) return <EmptyState title="No activity yet" body="Changes to the catalogue, criteria, certificates and staff accounts are listed here as they happen." />;
  return (
    <Well>
      <ActivityLedger entries={entries} />
    </Well>
  );
}
