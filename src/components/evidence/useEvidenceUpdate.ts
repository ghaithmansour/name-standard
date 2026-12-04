"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { notify } from "@/components/shell/Notices";
import { apiFetch, ApiClientError } from "@/lib/client/api";
import { EVIDENCE_ACTIONS, evidenceChangeMessage, type EvidenceActionKey, type Reevaluation } from "./actions";

/**
 * Change one evidence item's status. The server re-grades the device; this reports the outcome
 * and refreshes the page. Shared by the device page and the certification queue.
 */
export function useEvidenceUpdate(id: string, subject: string, opts: { hadCertificate?: boolean } = {}) {
  const router = useRouter();
  const [busy, setBusy] = useState<EvidenceActionKey | null>(null);
  const [, startTransition] = useTransition();

  async function run(key: EvidenceActionKey) {
    const action = EVIDENCE_ACTIONS[key];
    setBusy(key);
    try {
      const { reevaluation } = await apiFetch<{ reevaluation: Reevaluation }>(`/api/v1/evidence/${id}`, { method: "PATCH", body: JSON.stringify(action.body) });
      notify(evidenceChangeMessage(subject, action.done, reevaluation, opts));
      startTransition(() => router.refresh());
    } catch (e) {
      notify(e instanceof ApiClientError ? e.message : "The change was not saved. Check your connection and try again.", "warn");
    } finally {
      setBusy(null);
    }
  }

  return { busy, run };
}
