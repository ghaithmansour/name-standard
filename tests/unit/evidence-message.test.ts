import { expect, test } from "vitest";
import { EVIDENCE_ACTIONS, evidenceChangeMessage } from "@/components/evidence/actions";

const regraded = { previousGrade: "silver" as const, gradeChanged: true, evaluation: { awardedGrade: "gold" as const } };
const unchanged = { previousGrade: "silver" as const, gradeChanged: false, evaluation: { awardedGrade: "silver" as const } };

test("a re-grade leads the message, then what changed", () => {
  expect(evidenceChangeMessage("NPU benchmark", EVIDENCE_ACTIONS.lab.done, regraded)).toBe("Re-graded Silver → Gold. NPU benchmark verified by a lab.");
});

test("a re-grade of a certified device says the certificate is superseded", () => {
  expect(evidenceChangeMessage("NPU benchmark", EVIDENCE_ACTIONS.manufacturer.done, regraded, { hadCertificate: true })).toBe(
    "Re-graded Silver → Gold. NPU benchmark verified by the manufacturer. The previous certificate is now superseded; issue a new one.",
  );
});

test("an unchanged grade is stated, and the certificate is not mentioned", () => {
  expect(evidenceChangeMessage("NPU benchmark for HP EliteBook X G1a 14", EVIDENCE_ACTIONS.reject.done, unchanged, { hadCertificate: true })).toBe(
    "NPU benchmark for HP EliteBook X G1a 14 rejected. The grade stays Silver.",
  );
});

test("a first evaluation (no previous grade) is not called a re-grade", () => {
  expect(evidenceChangeMessage("Spec sheet", EVIDENCE_ACTIONS.pending.done, { previousGrade: null, gradeChanged: true, evaluation: { awardedGrade: "basic" } })).toBe(
    "Spec sheet marked pending. Graded Basic.",
  );
});
