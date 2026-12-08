import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DraftEditor } from "@/components/admin/criteria/DraftEditor";
import { EmptyState, PageHeader } from "@/components/hallmark/ui";
import { requireStaffPage } from "@/server/auth/page";
import { pageDb } from "@/server/page-data";
import { getDraft, listFrameworks } from "@/server/services/criteria";

export const metadata: Metadata = { title: "Edit draft criteria" };

export default function DraftPage() {
  return (
    <Suspense
      fallback={
        <div className="well flex min-h-[40vh] items-center justify-center" role="status">
          <span className="text-ink-3">Reading the draft…</span>
        </div>
      }
    >
      <DraftContent />
    </Suspense>
  );
}

async function DraftContent() {
  await requireStaffPage();
  const db = await pageDb();
  const [draft, all] = await Promise.all([getDraft(db), listFrameworks(db)]);
  if (!draft)
    return (
      <EmptyState
        title="There is no draft"
        body="Start a draft from the active version to change the criteria."
        action={
          <Link href="/admin/criteria" className="btn btn-plate">
            Back to criteria
          </Link>
        }
      />
    );
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[22px]">
      <PageHeader
        title={`Draft v${draft.definition.version}`}
        lead="Edit the criteria, grades and requirements. Nothing here affects any device until you publish."
        actions={
          <Link href="/admin/criteria" className="btn btn-line">
            Back to criteria
          </Link>
        }
      />
      <DraftEditor initial={draft.definition} publishedVersions={all.filter((f) => f.status !== "draft").map((f) => f.version)} />
    </div>
  );
}
