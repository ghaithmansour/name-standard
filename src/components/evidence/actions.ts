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

/** The part of a re-evaluation (PATCH /evidence, POST /evaluations) the UI reports on. */
export interface Reevaluation {
  previousGrade: GradeKey | null;
  gradeChanged: boolean;
  evaluation: { awardedGrade: GradeKey };
  /** Codes of the certificates this re-evaluation superseded (each is judged under its own version). */
  supersededCertificates: string[];
}

/** Names the certificates a re-evaluation superseded, or nothing when it superseded none. */
function supersededNote(codes: string[]): string {
  if (codes.length === 0) return "";
  if (codes.length === 1) return ` Certificate ${codes[0]} is now superseded; issue a new one.`;
  return ` Certificates ${codes.join(", ")} are now superseded; issue a new one.`;
}

/** One notice for an evidence change: the re-grade first when there is one, then what changed, then any certificate superseded. */
export function evidenceChangeMessage(subject: string, done: string, r: Reevaluation): string {
  const now = GRADE_LABEL[r.evaluation.awardedGrade];
  const cert = supersededNote(r.supersededCertificates);
  if (r.previousGrade === null) return `${subject} ${done}. Graded ${now}.${cert}`;
  if (!r.gradeChanged) return `${subject} ${done}. The grade stays ${now}.${cert}`;
  return `Re-graded ${GRADE_LABEL[r.previousGrade]} → ${now}. ${subject} ${done}.${cert}`;
}

/** The notice after staff re-run an evaluation. */
export function rerunMessage(r: Reevaluation & { evaluation: { total: number } }): string {
  const now = GRADE_LABEL[r.evaluation.awardedGrade];
  const cert = supersededNote(r.supersededCertificates);
  if (r.gradeChanged && r.previousGrade) return `Re-graded ${GRADE_LABEL[r.previousGrade]} → ${now}.${cert}`;
  return `Evaluation re-run: score ${r.evaluation.total.toFixed(1)}, ${now}.${cert || " Nothing changed."}`;
}
