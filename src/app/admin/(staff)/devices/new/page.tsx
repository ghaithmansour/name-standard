import type { Metadata } from "next";
import { Suspense } from "react";
import { listVendors } from "@/components/admin/queries";
import { DeviceForm } from "@/components/admin/DeviceForm";
import { emptyDeviceForm } from "@/components/admin/device-form";
import { PageHeader } from "@/components/hallmark/ui";
import { requireStaffPage } from "@/server/auth/page";
import { pageDb } from "@/server/page-data";

export const metadata: Metadata = { title: "New device" };

export default function NewDevicePage() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[22px]">
      <PageHeader title="New device" lead="Add a device to the catalogue. It is scored as soon as it is saved." />
      <Suspense
        fallback={
          <div className="well min-h-[420px]" role="status">
            <span className="text-ink-3">Opening the form…</span>
          </div>
        }
      >
        <NewDeviceContent />
      </Suspense>
    </div>
  );
}

async function NewDeviceContent() {
  await requireStaffPage();
  const vendors = await listVendors(await pageDb());
  return <DeviceForm mode="create" vendors={vendors} initial={emptyDeviceForm()} />;
}
