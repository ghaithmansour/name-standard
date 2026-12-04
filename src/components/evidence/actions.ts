import { GRADE_LABEL } from "@/engine/labels";
import type { GradeKey } from "@/engine/types";

/** Status changes a reviewer can make to an evidence item, with the request body and the past-tense wording. */
export const EVIDENCE_ACTIONS = {
  manufacturer: { text: "Verify by manufacturer", done: "verified by the manufacturer", body: { status: "verified", verifiedBy: "manufacturer" } },
  lab: { text: "Verify by lab", done: "verified by a lab", body: { status: "verified", verifiedBy: "lab" } },
  pending: { text: "Mark pending", done: "marked pending", body: { status: "pending" } },
  reject: { text: "Reject", done: "rejected", body: { status: "rejected" } },
} as const;

export type EvidenceActionKey = keyof typeof EVIDENCE_ACTIONS;

/** The part of the PATCH /evidence response the UI reports on. */
export interface Reevaluation {
  previousGrade: GradeKey | null;
  gradeChanged: boolean;
  evaluation: { awardedGrade: GradeKey };
}

/** One notice for an evidence change: the re-grade first when there is one, then what changed. */
export function evidenceChangeMessage(subject: string, done: string, r: Reevaluation, opts: { hadCertificate?: boolean } = {}): string {
  const now = GRADE_LABEL[r.evaluation.awardedGrade];
  if (r.previousGrade === null) return `${subject} ${done}. Graded ${now}.`;
  if (!r.gradeChanged) return `${subject} ${done}. The grade stays ${now}.`;
  const cert = opts.hadCertificate ? " The previous certificate is now superseded; issue a new one." : "";
  return `Re-graded ${GRADE_LABEL[r.previousGrade]} → ${now}. ${subject} ${done}.${cert}`;
}
