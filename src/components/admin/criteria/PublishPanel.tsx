"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { Well, SectionTitle } from "@/components/hallmark/ui";
import { notify } from "@/components/shell/Notices";
import { apiFetch, ApiClientError } from "@/lib/client/api";

/** Publish the draft: the confirmation repeats the preview counts and asks for the version label, then every device is re-scored. */
export function PublishPanel({ version, counts }: { version: string; counts: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function publish() {
    setBusy(true);
    try {
      const out = await apiFetch<{ version: string; reevaluated: number }>("/api/v1/frameworks/draft/publish", { method: "POST", body: JSON.stringify({ confirmVersion: version }) });
      notify(`Published v${out.version}. ${out.reevaluated} ${out.reevaluated === 1 ? "device" : "devices"} re-scored.`);
      router.push("/admin/criteria");
    } catch (e) {
      setOpen(false);
      notify(e instanceof ApiClientError ? e.message : "The draft was not published. Check your connection and try again.", "warn");
      setBusy(false);
    }
  }

  return (
    <Well aria-label="Publish">
      <SectionTitle>Publish v{version}</SectionTitle>
      <p className="mt-0 mb-4 max-w-[64ch] text-[14px] text-ink-2">If the changes above look right, publish them. You will be asked to type the version label first.</p>
      <button type="button" className="btn btn-plate" onClick={() => setOpen(true)}>
        Publish v{version}
      </button>
      <ConfirmDialog
        open={open}
        title={`Publish v${version}?`}
        body={
          <>
            <p>{counts}</p>
            <p>{`Publishing makes v${version} active and re-scores every device. Existing certificates stay valid until they expire.`}</p>
          </>
        }
        confirmLabel={`Publish v${version}`}
        typeToConfirm={version}
        busy={busy}
        onConfirm={publish}
        onCancel={() => setOpen(false)}
      />
    </Well>
  );
}
