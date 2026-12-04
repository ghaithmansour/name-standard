import type { Metadata } from "next";
import { PageHeader } from "@/components/hallmark/ui";
import { DecideWorkbench } from "@/components/decide/DecideWorkbench";

export const metadata: Metadata = { title: "Decide" };

export default function DecidePage() {
  return (
    <>
      <PageHeader
        title="Decide"
        lead="Describe the fleet and its hard requirements. Every evaluated device is checked, the ones that qualify are ranked, and each place on the list comes with its reasons."
      />
      <DecideWorkbench />
    </>
  );
}
