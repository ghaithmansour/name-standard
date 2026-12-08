"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { notify } from "@/components/shell/Notices";
import { apiFetch, ApiClientError } from "@/lib/client/api";
import { ConfirmDialog } from "./ConfirmDialog";

/** Archives a device (it leaves the public catalogue) or restores it, after a confirmation. */
export function ArchiveDevice({ slug, name, archived }: { slug: string; name: string; archived: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/devices/${encodeURIComponent(slug)}/archive`, { method: "POST", body: JSON.stringify({ archived: !archived }) });
      notify(archived ? `${name} restored to the public catalogue.` : `${name} archived.`);
      setOpen(false);
      router.refresh();
    } catch (e) {
      notify(e instanceof ApiClientError ? e.message : "The change was not saved. Check your connection and try again.", "warn");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="btn btn-line" onClick={() => setOpen(true)}>
        {archived ? "Restore" : "Archive"}
      </button>
      <ConfirmDialog
        open={open}
        title={archived ? `Restore ${name}?` : `Archive ${name}?`}
        body={<p>{archived ? "It returns to the public catalogue." : "It leaves the public catalogue. Its certificates stay verifiable until they expire or are revoked."}</p>}
        confirmLabel={archived ? "Restore device" : "Archive device"}
        busy={busy}
        onConfirm={run}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}
