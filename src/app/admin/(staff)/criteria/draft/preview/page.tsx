import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PublishPanel } from "@/components/admin/criteria/PublishPanel";
import { EmptyState, PageHeader, Well } from "@/components/hallmark/ui";
import { GRADE_LABEL } from "@/engine/labels";
import { fmtScore } from "@/lib/format";
import { requireStaffPage } from "@/server/auth/page";
import { pageDb } from "@/server/page-data";
import { getActiveFramework } from "@/server/services/frameworks";
import { getDraft, gradeChangeSummary, previewCountsText, previewDraft, type PreviewRow } from "@/server/services/criteria";

export const metadata: Metadata = { title: "Preview draft criteria" };

const changeText = (r: PreviewRow) =>
  r.change === "same" ? "No change" : `${r.change === "up" ? "Up" : "Down"}: ${GRADE_LABEL[r.active.grade]} → ${GRADE_LABEL[r.draft.grade]}`;

export default function PreviewPage() {
  return (
    <Suspense
      fallback={
        <div className="well flex min-h-[40vh] items-center justify-center" role="status">
          <span className="text-ink-3">Scoring every device against the draft…</span>
        </div>
      }
    >
      <PreviewContent />
    </Suspense>
  );
}

async function PreviewContent() {
  await requireStaffPage();
  const db = await pageDb();
  const draft = await getDraft(db);
  if (!draft)
    return (
      <EmptyState
        title="There is no draft"
        body="Start a draft from the active version to preview changes."
        action={
          <Link href="/admin/criteria" className="btn btn-plate">
            Back to criteria
          </Link>
        }
      />
    );
  if (draft.issues.length > 0)
    return (
      <EmptyState
        title="The draft has problems"
        body={`Fix ${draft.issues.length} ${draft.issues.length === 1 ? "problem" : "problems"} in the editor before previewing or publishing.`}
        action={
          <Link href="/admin/criteria/draft" className="btn btn-plate">
            Back to the draft
          </Link>
        }
      />
    );

  const [{ rows, counts }, active] = await Promise.all([previewDraft(db), getActiveFramework(db)]);
  const version = draft.definition.version;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[22px]">
      <PageHeader
        title={gradeChangeSummary(counts)}
        lead={`What every device would score under v${version}, compared with the active v${active.version}. Nothing changes until you publish.`}
        actions={
          <Link href="/admin/criteria/draft" className="btn btn-line">
            Back to the draft
          </Link>
        }
      />
      <Well aria-label="Device changes">
        <div className="overflow-x-auto">
          <table className="ledger min-w-[640px]">
            <thead>
              <tr>
                <th scope="col">Device</th>
                <th scope="col" className="num">
                  Score under v{active.version}
                </th>
                <th scope="col" className="num">
                  Score under v{version}
                </th>
                <th scope="col" className="pl-4">
                  Grade change
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.slug}>
                  <th scope="row" className="py-2.5 pr-3 text-left font-normal text-ink">
                    {r.name}
                  </th>
                  <td className="num">
                    {fmtScore(r.active.score)} <span className="text-ink-3">{GRADE_LABEL[r.active.grade]}</span>
                  </td>
                  <td className="num">
                    {fmtScore(r.draft.score)} <span className="text-ink-3">{GRADE_LABEL[r.draft.grade]}</span>
                  </td>
                  <td className={`pl-4 ${r.change === "down" ? "text-[#A85F33]" : r.change === "same" ? "text-ink-3" : "text-ink"}`}>{changeText(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Well>
      <PublishPanel version={version} counts={previewCountsText(counts)} />
    </div>
  );
}
