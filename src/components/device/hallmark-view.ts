import { GRADE_LABEL } from "@/engine/labels";
import type { GradeKey } from "@/engine/types";
import type { StripState } from "./HallmarkStrip";

interface HeldCertificate {
  grade: GradeKey;
  expiresAt: string;
  status: "active" | "superseded" | "revoked";
  framework: string;
}

/**
 * What the Hallmark column shows. A certificate that still stands (active, not expired) is what the
 * strip shows, struck, whatever the latest evaluation says; the evaluation only matters when none does.
 */
export function hallmarkView({
  grade,
  certifiable,
  cert,
  today,
  evaluationFramework,
}: {
  grade: GradeKey;
  certifiable: boolean;
  cert: HeldCertificate | null;
  today: string;
  evaluationFramework: string;
}) {
  const valid = cert !== null && cert.status === "active" && cert.expiresAt >= today;
  const olderVersion = valid && cert.framework !== evaluationFramework;
  const state: StripState = valid ? "struck" : !certifiable ? "assessment" : "ready";
  const stripGrade = valid ? cert.grade : grade;
  const crossVersion = olderVersion ? `Certified ${GRADE_LABEL[cert.grade]} under ${cert.framework} · scores ${GRADE_LABEL[grade]} under ${evaluationFramework}` : null;
  return { valid, olderVersion, state, stripGrade, crossVersion };
}
