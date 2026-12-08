import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { listVendors } from "@/components/admin/queries";
import { DeviceForm } from "@/components/admin/DeviceForm";
import { fromDevice } from "@/components/admin/device-form";
import { PageHeader } from "@/components/hallmark/ui";
import { requireStaffPage } from "@/server/auth/page";
import { pageDb } from "@/server/page-data";
import { getDevice } from "@/server/services/devices";

export const metadata: Metadata = { title: "Edit device" };

export default function EditDevicePage(props: PageProps<"/admin/devices/[slug]/edit">) {
  return (
    <Suspense
      fallback={
        <div className="well flex min-h-[40vh] items-center justify-center" role="status">
          <span className="text-ink-3">Reading the device record…</span>
        </div>
      }
    >
      <EditDeviceContent {...props} />
    </Suspense>
  );
}

async function EditDeviceContent({ params }: PageProps<"/admin/devices/[slug]/edit">) {
  await requireStaffPage();
  const { slug } = await params;
  const db = await pageDb();
  const [device, vendors] = await Promise.all([getDevice(db, slug), listVendors(db)]);
  if (!device) notFound();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[22px]">
      <PageHeader title={`Edit ${device.name}`} lead="Changes to scored figures re-score the device at once. The web address cannot be changed." />
      <DeviceForm mode="edit" slug={device.slug} deviceName={device.name} vendors={vendors} initial={fromDevice(device, vendors)} />
    </div>
  );
}
