"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { notify } from "@/components/shell/Notices";
import { apiFetch, ApiClientError } from "@/lib/client/api";

const fail = (e: unknown) => notify(e instanceof ApiClientError ? e.message : "That did not work. Check your connection and try again.", "warn");

/** Creates a draft from the active version and opens it. */
export function StartDraft() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function start() {
    setBusy(true);
    try {
      await apiFetch("/api/v1/frameworks/draft", { method: "POST" });
      notify("Draft started from the active version.");
      router.push("/admin/criteria/draft");
    } catch (e) {
      fail(e);
      setBusy(false);
    }
  }
  return (
    <button type="button" className="btn btn-plate" disabled={busy} onClick={start}>
      {busy ? "Starting…" : "Start a draft"}
    </button>
  );
}

/** Throws the draft away, after a confirmation. */
export function DiscardDraft({ version }: { version: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  async function discard() {
    setBusy(true);
    try {
      await apiFetch("/api/v1/frameworks/draft", { method: "DELETE" });
      notify(`Draft v${version} discarded.`);
      setOpen(false);
      router.refresh();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button type="button" className="btn btn-line" onClick={() => setOpen(true)}>
        Discard<span className="sr-only"> draft v{version}</span>
      </button>
      <ConfirmDialog
        open={open}
        title={`Discard draft v${version}?`}
        body={<p>Your edits to the draft are deleted. The active version is not affected.</p>}
        confirmLabel="Discard draft"
        busy={busy}
        onConfirm={discard}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}
