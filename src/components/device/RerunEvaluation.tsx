"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { notify } from "@/components/shell/Notices";
import { GRADE_LABEL } from "@/engine/labels";
import type { GradeKey } from "@/engine/types";
import { apiFetch, ApiClientError } from "@/lib/client/api";

/** Run (or re-run) the evaluation for a device that has none yet, then refresh the page. */
export function RerunEvaluation({ slug, label = "Re-run evaluation" }: { slug: string; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();
  return (
    <button
      type="button"
      className="btn btn-plate"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const r = await apiFetch<{ evaluation: { awardedGrade: GradeKey; total: number } }>("/api/v1/evaluations", { method: "POST", body: JSON.stringify({ slug }) });
          notify(`Evaluated: score ${r.evaluation.total.toFixed(1)}, ${GRADE_LABEL[r.evaluation.awardedGrade]}.`);
          startTransition(() => router.refresh());
        } catch (e) {
          notify(e instanceof ApiClientError ? e.message : "The evaluation did not complete. Check your connection and try again.", "warn");
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? "Evaluating…" : label}
    </button>
  );
}
