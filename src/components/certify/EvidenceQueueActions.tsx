"use client";

import { EVIDENCE_ACTIONS, type EvidenceActionKey } from "@/components/evidence/actions";
import { useEvidenceUpdate } from "@/components/evidence/useEvidenceUpdate";

const QUEUE_ACTIONS: EvidenceActionKey[] = ["manufacturer", "lab", "reject"];

/** Decide on one evidence item; the device is re-graded straight away. */
export function EvidenceQueueActions({ id, deviceName, evidenceLabel }: { id: string; deviceName: string; evidenceLabel: string }) {
  const { busy, run } = useEvidenceUpdate(id, `${evidenceLabel} for ${deviceName}`);

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={`Decide on ${evidenceLabel.toLowerCase()} for ${deviceName}`}>
      {QUEUE_ACTIONS.map((k) => (
        <button key={k} type="button" className="btn btn-line btn-sm" disabled={busy !== null} aria-busy={busy === k || undefined} onClick={() => run(k)}>
          {busy === k ? "Saving…" : EVIDENCE_ACTIONS[k].text}
        </button>
      ))}
    </div>
  );
}
