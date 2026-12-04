"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiFetch, ApiClientError } from "@/lib/client/api";
import { notify } from "./Notices";

/** Restores the seed data between demonstrations. Two clicks, so it is never triggered by accident. */
export function ResetDemo() {
  const router = useRouter();
  const [stage, setStage] = useState<"idle" | "confirm" | "working">("idle");

  const reset = async () => {
    setStage("working");
    try {
      await apiFetch("/api/v1/demo/reset", { method: "POST", body: "{}" });
      notify("Demo data restored: every device, evaluation and certificate is back to the starting state.");
      router.refresh();
    } catch (e) {
      notify(e instanceof ApiClientError ? e.message : "The demo data could not be reset. Try again.", "warn");
    } finally {
      setStage("idle");
    }
  };

  if (stage === "idle") {
    return (
      <button type="button" className="btn btn-line btn-sm" onClick={() => setStage("confirm")}>
        Reset demo data
      </button>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-2 text-[13px] text-ink-2">
      Restore the starting data? Certificates and changes made in this demo are removed.
      <button type="button" className="btn btn-plate btn-sm" onClick={reset} disabled={stage === "working"}>
        {stage === "working" ? "Resetting…" : "Confirm reset"}
      </button>
      <button type="button" className="btn btn-line btn-sm" onClick={() => setStage("idle")} disabled={stage === "working"}>
        Keep the data
      </button>
    </span>
  );
}
