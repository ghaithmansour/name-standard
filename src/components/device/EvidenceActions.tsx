"use client";

import { EVIDENCE_ACTIONS, type EvidenceActionKey } from "@/components/evidence/actions";
import { useEvidenceUpdate } from "@/components/evidence/useEvidenceUpdate";

type Status = "submitted" | "pending" | "verified" | "rejected";
type VerifiedBy = "manufacturer" | "lab" | "name_standard" | null;

const isCurrent = (key: EvidenceActionKey, status: Status, by: VerifiedBy) =>
  (key === "manufacturer" && status === "verified" && by === "manufacturer") ||
  (key === "lab" && status === "verified" && by === "lab") ||
  (key === "pending" && status === "pending") ||
  (key === "reject" && status === "rejected");

/** Change an evidence item's status. The device is re-graded on the server; the page then refreshes. */
export function EvidenceActions({ id, label, status, verifiedBy, hasCertificate }: { id: string; label: string; status: Status; verifiedBy: VerifiedBy; hasCertificate: boolean }) {
  const { busy, run } = useEvidenceUpdate(id, label, { hadCertificate: hasCertificate });
  const keys = (Object.keys(EVIDENCE_ACTIONS) as EvidenceActionKey[]).filter((k) => !isCurrent(k, status, verifiedBy));

  return (
    <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={`Change the status of the ${label.toLowerCase()}`}>
      {keys.map((k) => (
        <button
          key={k}
          type="button"
          disabled={busy !== null}
          aria-busy={busy === k || undefined}
          onClick={() => run(k)}
          className="btn rounded-[4px] px-2 py-[3px] text-[12.5px] font-normal text-ink-2 shadow-[inset_0_0_0_1px_rgba(206,216,211,0.26)] hover:text-ink hover:shadow-[inset_0_0_0_1px_rgba(236,232,222,0.6)]"
        >
          {busy === k ? "Saving…" : EVIDENCE_ACTIONS[k].text}
        </button>
      ))}
    </div>
  );
}
