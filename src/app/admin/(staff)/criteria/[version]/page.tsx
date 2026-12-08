import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CriteriaTable, GradeList } from "@/components/evaluate/Framework";
import { PageHeader, SampleNote, SectionTitle, Well } from "@/components/hallmark/ui";
import { fmtDate } from "@/lib/format";
import { requireStaffPage } from "@/server/auth/page";
import { pageDb } from "@/server/page-data";
import { getFrameworkByVersion } from "@/server/services/frameworks";

export const metadata: Metadata = { title: "Criteria version" };

const STATUS = { active: "Active", retired: "Retired", draft: "Draft" } as const;

export default function CriteriaVersionPage(props: PageProps<"/admin/criteria/[version]">) {
  return (
    <Suspense
      fallback={
        <div className="well flex min-h-[40vh] items-center justify-center" role="status">
          <span className="text-ink-3">Reading the criteria…</span>
        </div>
      }
    >
      <VersionContent {...props} />
    </Suspense>
  );
}

async function VersionContent({ params }: PageProps<"/admin/criteria/[version]">) {
  await requireStaffPage();
  const { version } = await params;
  const row = await getFrameworkByVersion(await pageDb(), decodeURIComponent(version));
  if (!row) notFound();
  const f = row.definition;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[22px]">
      <PageHeader
        title={`${row.name} v${row.version}`}
        lead={
          <>
            {STATUS[row.status]}
            {row.publishedAt ? `, published ${fmtDate(row.publishedAt.toISOString())}` : ""}. Certificates valid for {f.certificateValidityMonths} months. <SampleNote />
          </>
        }
        actions={
          <>
            {row.status === "draft" && (
              <Link href="/admin/criteria/draft" className="btn btn-plate">
                Edit draft
              </Link>
            )}
            <Link href="/admin/criteria" className="btn btn-line">
              Back to criteria
            </Link>
          </>
        }
      />
      <Well aria-label="Dimension weights">
        <SectionTitle>Dimension weights</SectionTitle>
        <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-1 p-0 text-[14px] text-ink-2">
          {f.dimensions.map((d) => (
            <li key={d.key}>
              {d.label} <b className="font-semibold text-ink">{d.weight}%</b>
            </li>
          ))}
        </ul>
      </Well>
      {f.dimensions.map((d) => (
        <Well key={d.key} aria-label={`${d.label} criteria`}>
          <SectionTitle note={`${d.weight}% of the total`}>{d.label}</SectionTitle>
          <div className="overflow-x-auto">
            <CriteriaTable d={d} />
          </div>
        </Well>
      ))}
      <Well aria-label="Grades">
        <SectionTitle>Grades</SectionTitle>
        <GradeList f={f} />
      </Well>
    </div>
  );
}
