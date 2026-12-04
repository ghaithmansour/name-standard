"use client";

import { useEffect, useState } from "react";

const EVENT = "ns:notice";
type Tone = "info" | "warn";

/** Show a short confirmation or warning in the notice area. */
export function notify(message: string, tone: Tone = "info") {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { message, tone, id: Date.now() + Math.random() } }));
}

/** Polite live region in the corner; each notice stays 5 seconds. */
export function Notices() {
  const [items, setItems] = useState<{ id: number; message: string; tone: Tone }[]>([]);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail as { id: number; message: string; tone: Tone };
      setItems((xs) => [...xs.slice(-2), d]);
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== d.id)), 5000);
    };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return (
    <div aria-live="polite" className="pointer-events-none fixed right-5 bottom-5 z-50 flex max-w-[380px] flex-col gap-2">
      {items.map((n) => (
        <p
          key={n.id}
          className={`m-0 rounded-md px-4 py-3 text-[14px] shadow-[0_8px_20px_-6px_rgba(0,0,0,0.7)] ${n.tone === "warn" ? "bg-[#3a2418] text-[#f3d2bb] shadow-[inset_0_0_0_1px_#D69062]" : "bg-velvet-deep text-ink shadow-[inset_0_0_0_1px_rgba(206,216,211,0.35)]"}`}
        >
          {n.message}
        </p>
      ))}
    </div>
  );
}
