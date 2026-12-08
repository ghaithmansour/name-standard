import { expect, test } from "vitest";
import { EVIDENCE_ACTIONS, evidenceChangeMessage, rerunMessage } from "@/components/evidence/actions";

const regraded = { previousGrade: "silver" as const, gradeChanged: true, evaluation: { awardedGrade: "gold" as const }, supersededCertificates: [] };
const unchanged = { previousGrade: "silver" as const, gradeChanged: false, evaluation: { awardedGrade: "silver" as const }, supersededCertificates: [] };

test("a re-grade leads the message, then what changed", () => {
  expect(evidenceChangeMessage("NPU benchmark", EVIDENCE_ACTIONS.lab.done, regraded)).toBe("Re-graded Silver → Gold. NPU benchmark verified by a lab.");
});

test("a re-grade that superseded a certificate names it", () => {
  expect(evidenceChangeMessage("NPU benchmark", EVIDENCE_ACTIONS.manufacturer.done, { ...regraded, supersededCertificates: ["NS-2026-1204-D60C"] })).toBe(
    "Re-graded Silver → Gold. NPU benchmark verified by the manufacturer. Certificate NS-2026-1204-D60C is now superseded; issue a new one.",
  );
});

test("a re-grade under the active version that left an older-version certificate standing does not call it superseded", () => {
  expect(evidenceChangeMessage("NPU benchmark", EVIDENCE_ACTIONS.lab.done, regraded)).not.toContain("superseded");
});

test("an unchanged grade is stated, and a certificate superseded under its own version is still reported", () => {
  expect(evidenceChangeMessage("NPU benchmark for HP EliteBook X G1a 14", EVIDENCE_ACTIONS.reject.done, unchanged)).toBe(
    "NPU benchmark for HP EliteBook X G1a 14 rejected. The grade stays Silver.",
  );
  expect(evidenceChangeMessage("NPU benchmark", EVIDENCE_ACTIONS.reject.done, { ...unchanged, supersededCertificates: ["NS-2026-1204-D60C"] })).toBe(
    "NPU benchmark rejected. The grade stays Silver. Certificate NS-2026-1204-D60C is now superseded; issue a new one.",
  );
});

test("a first evaluation (no previous grade) is not called a re-grade", () => {
  expect(evidenceChangeMessage("Spec sheet", EVIDENCE_ACTIONS.pending.done, { previousGrade: null, gradeChanged: true, evaluation: { awardedGrade: "basic" }, supersededCertificates: [] })).toBe(
    "Spec sheet marked pending. Graded Basic.",
  );
});

test("a re-run names a superseded certificate only when there is one", () => {
  const evaluation = { awardedGrade: "silver" as const, total: 84.2 };
  expect(rerunMessage({ previousGrade: "gold", gradeChanged: true, evaluation, supersededCertificates: [] })).toBe("Re-graded Gold → Silver.");
  expect(rerunMessage({ previousGrade: "gold", gradeChanged: true, evaluation, supersededCertificates: ["NS-2026-1204-D60C"] })).toBe(
    "Re-graded Gold → Silver. Certificate NS-2026-1204-D60C is now superseded; issue a new one.",
  );
  expect(rerunMessage({ previousGrade: "silver", gradeChanged: false, evaluation, supersededCertificates: [] })).toBe("Evaluation re-run: score 84.2, Silver. Nothing changed.");
  expect(rerunMessage({ previousGrade: "silver", gradeChanged: false, evaluation, supersededCertificates: ["NS-2026-1204-D60C"] })).toBe(
    "Evaluation re-run: score 84.2, Silver. Certificate NS-2026-1204-D60C is now superseded; issue a new one.",
  );
});
