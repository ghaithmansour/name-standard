import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminBrand } from "@/components/admin/AdminNav";
import { SignInForm } from "@/components/admin/SignInForm";
import { Well } from "@/components/hallmark/ui";
import { NO_ACCOUNT_NOTICE } from "@/server/auth/policy";
import { staffUsers } from "@/server/db/schema";
import { pageDb } from "@/server/page-data";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  return (
    <main id="content" className="mx-auto grid max-w-[440px] gap-6 px-3.5 pt-10 pb-16 min-[760px]:pt-16">
      <AdminBrand />
      <Well>
        <h1 className="mb-1.5 text-[29px] leading-tight">Sign in to staff admin</h1>
        <p className="mt-0 mb-5 text-[14px] text-ink-2">For the people who maintain the catalogue, criteria and certificates.</p>
        <Suspense fallback={<div className="min-h-[220px]" role="status" aria-label="Loading the sign-in form" />}>
          <LoginContent searchParams={searchParams} />
        </Suspense>
      </Well>
    </main>
  );
}

async function LoginContent({ searchParams }: Pick<PageProps<"/admin/login">, "searchParams">) {
  const { next } = await searchParams;
  const bootstrapSet = Boolean(process.env.ADMIN_USERNAME && process.env.ADMIN_INITIAL_PASSWORD);
  const noAccount = !bootstrapSet && (await (await pageDb()).$count(staffUsers)) === 0;
  return (
    <>
      {noAccount && <p className="mt-0 mb-5 rounded-[6px] bg-paper px-4 py-3 text-[13.5px] text-ink-2 shadow-[inset_0_0_0_1px_rgba(18,58,51,0.2)]">{NO_ACCOUNT_NOTICE}</p>}
      <SignInForm next={typeof next === "string" ? next : undefined} />
    </>
  );
}
