import type { Metadata } from "next";
import { Suspense } from "react";
import { PasswordForm } from "@/components/admin/PasswordForm";
import { PageHeader, Well } from "@/components/hallmark/ui";
import { requireStaffPage } from "@/server/auth/page";

export const metadata: Metadata = { title: "Change password" };

export default function PasswordPage() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[22px]">
      <Suspense fallback={<PageHeader title="Change your password" />}>
        <PasswordContent />
      </Suspense>
    </div>
  );
}

async function PasswordContent() {
  const staff = await requireStaffPage({ allowPasswordChange: true });
  return (
    <>
      <PageHeader
        title="Change your password"
        lead={
          staff.mustChangePassword
            ? "You signed in with a temporary password. Choose your own before you continue."
            : "Choose a new password. Your other sessions are signed out when it changes."
        }
      />
      <Well className="max-w-[520px]">
        <PasswordForm />
      </Well>
    </>
  );
}
