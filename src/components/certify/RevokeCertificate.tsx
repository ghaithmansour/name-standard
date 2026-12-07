"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import { notify } from "@/components/shell/Notices";
import { ErrorText } from "@/components/hallmark/fields";
import { ApiClientError, apiFetch } from "@/lib/client/api";

/** Revoke button with a confirmation dialog that asks for the reason (shown in the public history). */
export function RevokeCertificate({ code, deviceName }: { code: string; deviceName: string }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const fieldId = `revoke-reason-${useId().replace(/:/g, "")}`;

  const open = () => {
    setReason("");
    setError(undefined);
    dialog.current?.showModal();
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!reason.trim()) {
      setError("Enter a reason. It appears in the certificate's public history.");
      return;
    }
    setBusy(true);
    try {
      await apiFetch(`/api/v1/certificates/${encodeURIComponent(code)}/revoke`, { method: "POST", body: JSON.stringify({ reason: reason.trim() }) });
      dialog.current?.close();
      router.refresh();
      notify(`Certificate ${code} for ${deviceName} revoked. Its public page now says so.`);
    } catch (err) {
      const detail = err instanceof ApiClientError ? err.details?.find((d) => d.path === "reason")?.message : undefined;
      setError(
        detail && /<=300/.test(detail) ? "Keep the reason to 300 characters or fewer." : err instanceof Error ? err.message : "The certificate could not be revoked. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="btn btn-line btn-sm" onClick={open} aria-label={`Revoke ${code}`}>
        Revoke
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={`${fieldId}-title`}
        className="m-auto w-[min(460px,92vw)] rounded-[10px] border-0 bg-paper p-6 text-left text-ink shadow-[0_0_0_1px_rgba(18,58,51,0.15),0_24px_60px_-12px_rgba(18,58,51,0.4)] backdrop:bg-velvet/30"
      >
        <form onSubmit={submit} noValidate>
          <h2 id={`${fieldId}-title`} className="mb-1 text-[22px]">
            Revoke certificate {code}
          </h2>
          <p className="mt-0 mb-4 text-[14px] text-ink-2">{deviceName}. Revoking cannot be undone; anyone who checks the code will see that it was withdrawn and why.</p>
          <label className="label" htmlFor={fieldId}>
            Reason for revoking
          </label>
          <textarea
            id={fieldId}
            className="field min-h-[88px] resize-y"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={300}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${fieldId}-error` : `${fieldId}-hint`}
          />
          {!error && (
            <p id={`${fieldId}-hint`} className="mt-1.5 mb-0 text-[12.5px] text-ink-3">
              Shown in the public history. Up to 300 characters.
            </p>
          )}
          <ErrorText id={`${fieldId}-error`}>{error}</ErrorText>
          <div className="mt-5 flex flex-wrap justify-end gap-2.5">
            <button type="button" className="btn btn-line" onClick={() => dialog.current?.close()}>
              Keep certificate
            </button>
            <button type="submit" className="btn btn-plate" disabled={busy}>
              {busy ? "Revoking…" : "Revoke certificate"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
