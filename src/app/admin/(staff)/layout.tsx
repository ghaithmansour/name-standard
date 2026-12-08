import { Suspense } from "react";
import { AdminBrand, AdminLinks, AdminNav } from "@/components/admin/AdminNav";
import { SignOutButton } from "@/components/admin/SignOutButton";
import { requireStaffPage } from "@/server/auth/page";

/** The staff admin shell: brand, sections, and who is signed in. Each page checks the session itself. */
export default function StaffLayout({ children }: LayoutProps<"/admin">) {
  return (
    <>
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-velvet focus:text-white focus:px-3 focus:py-2">
        Skip to content
      </a>
      <header className="flex flex-wrap items-center gap-3.5 border-b border-pewter px-[18px] pt-4 pb-2.5 min-[1100px]:flex-nowrap min-[1100px]:gap-9 min-[1100px]:px-10 min-[1100px]:pt-[18px] min-[1100px]:pb-3.5">
        <AdminBrand />
        <Suspense fallback={<AdminLinks path={null} />}>
          <AdminNav />
        </Suspense>
        <div className="ml-auto flex min-h-[32px] items-center gap-3">
          <Suspense fallback={null}>
            <SignedIn />
          </Suspense>
        </div>
      </header>
      <main id="content" className="mx-auto max-w-[1520px] px-3.5 pt-5 pb-10 min-[760px]:px-10">
        {children}
      </main>
    </>
  );
}

async function SignedIn() {
  const staff = await requireStaffPage({ allowPasswordChange: true });
  return (
    <>
      <span className="text-[13.5px] whitespace-nowrap text-ink-3">
        Signed in as{" "}
        <span data-testid="signed-in-as" className="text-ink">
          {staff.displayName}
        </span>
      </span>
      <SignOutButton />
    </>
  );
}
