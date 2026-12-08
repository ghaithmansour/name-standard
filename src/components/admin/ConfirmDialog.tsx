"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/**
 * Modal confirmation for staff actions. With `typeToConfirm`, the confirm button stays off until
 * that exact value is typed.
 */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  typeToConfirm,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  typeToConfirm?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [typed, setTyped] = useState("");
  const id = useId();

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const matches = typeToConfirm === undefined || typed === typeToConfirm;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      onClose={() => setTyped("")}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      className="m-auto w-[min(460px,92vw)] rounded-[10px] border-0 bg-paper p-6 text-ink shadow-[0_0_0_1px_rgba(18,58,51,0.15),0_24px_60px_-12px_rgba(18,58,51,0.4)] backdrop:bg-velvet/30"
    >
      <form
        method="dialog"
        onSubmit={(e) => {
          e.preventDefault();
          if (matches && !busy) onConfirm();
        }}
      >
        <h2 id={`${id}-title`} className="mb-2 text-[22px]">
          {title}
        </h2>
        <div className="mb-4 text-[14px] text-ink-2 [&_p]:mt-0 [&_p]:mb-3">{body}</div>
        {typeToConfirm !== undefined && (
          <>
            <label className="label" htmlFor={`${id}-confirm`}>
              Type {typeToConfirm} to confirm
            </label>
            <input id={`${id}-confirm`} className="field" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </>
        )}
        <div className="mt-5 flex flex-wrap justify-end gap-2.5">
          <button type="button" className="btn btn-line" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-plate" disabled={busy || !matches}>
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
