"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { GRADE_LABEL } from "@/engine/labels";
import type { GradeKey } from "@/engine/types";
import { notify } from "@/components/shell/Notices";
import { apiFetch } from "@/lib/client/api";

interface PatchResponse {
  reevaluation: { previousGrade: GradeKey | null; gradeChanged: boolean; evaluation: { awardedGrade: GradeKey } };
}

const ACTIONS = [
  { key: "manufacturer", label: "Verify by manufacturer", body: { status: "verified", verifiedBy: "manufacturer" }, done: "verified by the manufacturer" },
  { key: "lab", label: "Verify by lab", body: { status: "verified", verifiedBy: "lab" }, done: "verified by a lab" },
  { key: "reject", label: "Reject", body: { status: "rejected" }, done: "rejected" },
] as const;

/** Decide on one evidence item; the device is re-graded straight away. */
export function EvidenceQueueActions({ id, deviceName, evidenceLabel }: { id: string; deviceName: string; evidenceLabel: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function act(a: (typeof ACTIONS)[number]) {
    setBusy(a.key);
    try {
      const r = await apiFetch<PatchResponse>(`/api/v1/evidence/${id}`, { method: "PATCH", body: JSON.stringify(a.body) });
      const { previousGrade, gradeChanged, evaluation } = r.reevaluation;
      router.refresh();
      notify(
        gradeChanged && previousGrade
          ? `${deviceName}: ${evidenceLabel.toLowerCase()} ${a.done}. Grade ${GRADE_LABEL[previousGrade]} → ${GRADE_LABEL[evaluation.awardedGrade]}.`
          : `${deviceName}: ${evidenceLabel.toLowerCase()} ${a.done}. The grade stays ${GRADE_LABEL[evaluation.awardedGrade]}.`,
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "The evidence could not be updated. Try again.", "warn");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={`Decide on ${evidenceLabel.toLowerCase()} for ${deviceName}`}>
      {ACTIONS.map((a) => (
        <button key={a.key} type="button" className="btn btn-line btn-sm" disabled={busy !== null} onClick={() => act(a)}>
          {busy === a.key ? "Saving…" : a.label}
        </button>
      ))}
    </div>
  );
}
