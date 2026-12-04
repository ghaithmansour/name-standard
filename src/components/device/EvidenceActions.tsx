"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { notify } from "@/components/shell/Notices";
import { GRADE_LABEL } from "@/engine/labels";
import type { GradeKey } from "@/engine/types";
import { apiFetch, ApiClientError } from "@/lib/client/api";

type Status = "submitted" | "pending" | "verified" | "rejected";
type VerifiedBy = "manufacturer" | "lab" | "name_standard" | null;

interface PatchResult {
  reevaluation: { previousGrade: GradeKey | null; gradeChanged: boolean; evaluation: { awardedGrade: GradeKey; total: number } };
}

const ACTIONS = [
  { key: "manufacturer", text: "Verify by manufacturer", done: "verified by the manufacturer", body: { status: "verified", verifiedBy: "manufacturer" } },
  { key: "lab", text: "Verify by lab", done: "verified by a lab", body: { status: "verified", verifiedBy: "lab" } },
  { key: "pending", text: "Mark pending", done: "marked pending", body: { status: "pending" } },
  { key: "reject", text: "Reject", done: "rejected", body: { status: "rejected" } },
] as const;

const isCurrent = (key: (typeof ACTIONS)[number]["key"], status: Status, by: VerifiedBy) =>
  (key === "manufacturer" && status === "verified" && by === "manufacturer") ||
  (key === "lab" && status === "verified" && by === "lab") ||
  (key === "pending" && status === "pending") ||
  (key === "reject" && status === "rejected");

/** Change an evidence item's status. The device is re-graded on the server; the page then refreshes. */
export function EvidenceActions({ id, label, status, verifiedBy, hasCertificate }: { id: string; label: string; status: Status; verifiedBy: VerifiedBy; hasCertificate: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  async function run(action: (typeof ACTIONS)[number]) {
    setBusy(action.key);
    try {
      const { reevaluation: r } = await apiFetch<PatchResult>(`/api/v1/evidence/${id}`, { method: "PATCH", body: JSON.stringify(action.body) });
      const now = GRADE_LABEL[r.evaluation.awardedGrade];
      if (r.gradeChanged && r.previousGrade) {
        const cert = hasCertificate ? " The previous certificate is now superseded; issue a new one." : "";
        notify(`Re-graded ${GRADE_LABEL[r.previousGrade]} → ${now}. ${label} ${action.done}.${cert}`);
      } else {
        notify(`${label} ${action.done}. The grade stays ${now}.`);
      }
      startTransition(() => router.refresh());
    } catch (e) {
      notify(e instanceof ApiClientError ? e.message : "The change was not saved. Check your connection and try again.", "warn");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={`Change the status of the ${label.toLowerCase()}`}>
      {ACTIONS.filter((a) => !isCurrent(a.key, status, verifiedBy)).map((a) => (
        <button
          key={a.key}
          type="button"
          disabled={busy !== null}
          aria-busy={busy === a.key || undefined}
          onClick={() => run(a)}
          className="btn rounded-[4px] px-2 py-[3px] text-[12.5px] font-normal text-ink-2 shadow-[inset_0_0_0_1px_rgba(206,216,211,0.26)] hover:text-ink hover:shadow-[inset_0_0_0_1px_rgba(236,232,222,0.6)]"
        >
          {busy === a.key ? "Saving…" : a.text}
        </button>
      ))}
    </div>
  );
}
