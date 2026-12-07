"use client";

import { useEffect, useRef, useState } from "react";
import { PASSCODE_EVENT, type PasscodeRequest } from "@/lib/client/api";

/** Asks for the demo passcode when a write action needs it (see apiFetch). */
export function PasscodeDialog() {
  const [request, setRequest] = useState<PasscodeRequest | null>(null);
  const [value, setValue] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const on = (e: Event) => {
      setValue("");
      setRequest((e as CustomEvent<PasscodeRequest>).detail);
    };
    window.addEventListener(PASSCODE_EVENT, on);
    return () => window.removeEventListener(PASSCODE_EVENT, on);
  }, []);

  useEffect(() => {
    if (request && !dialog.current?.open) dialog.current?.showModal();
  }, [request]);

  const close = (answer: string | null) => {
    request?.resolve(answer);
    setRequest(null);
    dialog.current?.close();
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="passcode-title"
      onCancel={(e) => {
        e.preventDefault();
        close(null);
      }}
      className="m-auto w-[min(420px,92vw)] rounded-[10px] border-0 bg-paper p-6 text-ink shadow-[0_0_0_1px_rgba(18,58,51,0.15),0_24px_60px_-12px_rgba(18,58,51,0.4)] backdrop:bg-velvet/30"
    >
      <form
        method="dialog"
        onSubmit={(e) => {
          e.preventDefault();
          close(value.trim() || null);
        }}
      >
        <h2 id="passcode-title" className="mb-2 text-[22px]">
          Enter the demo passcode
        </h2>
        <p className="mt-0 mb-4 text-[14px] text-ink-2">This action changes demonstration data, so it is protected. Browsing, comparing and downloading reports do not need the passcode.</p>
        {request?.wrong && <p className="mt-0 mb-3 text-[14px] text-[#A85F33]">That passcode was not accepted. Check it and try again.</p>}
        <label className="label" htmlFor="passcode">
          Passcode
        </label>
        <input id="passcode" type="password" autoComplete="off" className="field" value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
        <div className="mt-5 flex justify-end gap-2.5">
          <button type="button" className="btn btn-line" onClick={() => close(null)}>
            Cancel
          </button>
          <button type="submit" className="btn btn-plate">
            Continue
          </button>
        </div>
      </form>
    </dialog>
  );
}
