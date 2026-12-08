import type { Metadata } from "next";
import { Suspense } from "react";
import { StaffManager } from "@/components/admin/StaffManager";
import { PageHeader } from "@/components/hallmark/ui";
import { requireStaffPage } from "@/server/auth/page";
import { listStaff } from "@/server/auth/staff";
import { pageDb } from "@/server/page-data";

export const metadata: Metadata = { title: "Staff" };

export default function StaffPage() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[22px]">
      <PageHeader title="Staff" lead="Everyone who can sign in to the staff admin. Accounts are disabled, never deleted, so the activity log keeps its names." />
      <Suspense
        fallback={
          <div className="well min-h-[320px]" role="status">
            <span className="text-ink-3">Reading the staff accounts…</span>
          </div>
        }
      >
        <StaffContent />
      </Suspense>
    </div>
  );
}

async function StaffContent() {
  const me = await requireStaffPage();
  const staff = await listStaff(await pageDb());
  return <StaffManager staff={staff} meId={me.id} />;
}
