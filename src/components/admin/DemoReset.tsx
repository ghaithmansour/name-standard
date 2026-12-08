"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiFetch, ApiClientError } from "@/lib/client/api";
import { notify } from "@/components/shell/Notices";
import { ConfirmDialog } from "./ConfirmDialog";

/** Restores the seed data between demonstrations, after a confirmation. */
export function DemoReset() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const reset = async () => {
    setBusy(true);
    try {
      await apiFetch("/api/v1/demo/reset", { method: "POST", body: "{}" });
      notify("Demo data restored. Staff accounts are unchanged.");
      setOpen(false);
      router.refresh();
    } catch (e) {
      notify(e instanceof ApiClientError ? e.message : "The demo data could not be reset. Try again.", "warn");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="btn btn-line btn-sm" onClick={() => setOpen(true)}>
        Reset demo data
      </button>
      <ConfirmDialog
        open={open}
        title="Reset the demo data?"
        body={<p>This restores the seed catalogue, criteria and certificates. Staff accounts are kept.</p>}
        confirmLabel="Reset demo data"
        busy={busy}
        onConfirm={reset}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}
