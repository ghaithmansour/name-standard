import { describe, expect, it } from "vitest";
import { hallmarkView } from "@/components/device/hallmark-view";

const today = "2026-12-08";
const cert = { grade: "gold" as const, expiresAt: "2027-12-08", status: "active" as const, framework: "NSF 1.0" };
const base = { grade: "silver" as const, certifiable: true, today, evaluationFramework: "NSF 1.0" };

describe("hallmarkView", () => {
  it("a valid same-version certificate is struck with no cross-version line", () => {
    expect(hallmarkView({ ...base, grade: "gold", cert })).toMatchObject({ valid: true, olderVersion: false, state: "struck", stripGrade: "gold", crossVersion: null });
  });
  it("a valid older-version certificate that is still certifiable shows the cross-version line", () => {
    const v = hallmarkView({ ...base, evaluationFramework: "NSF 1.1", cert });
    expect(v).toMatchObject({ valid: true, olderVersion: true, state: "struck", stripGrade: "gold" });
    expect(v.crossVersion).toBe("Certified Gold under NSF 1.0 · scores Silver under NSF 1.1");
  });
  it("a valid older-version certificate on a device that is no longer certifiable stays struck", () => {
    const v = hallmarkView({ ...base, grade: "basic", certifiable: false, evaluationFramework: "NSF 1.1", cert });
    expect(v).toMatchObject({ valid: true, state: "struck", stripGrade: "gold" });
  });
  it("an expired certificate is not valid", () => {
    expect(hallmarkView({ ...base, cert: { ...cert, expiresAt: "2026-12-07" } })).toMatchObject({ valid: false, state: "ready", stripGrade: "silver", crossVersion: null });
  });
  it.each(["revoked", "superseded"] as const)("a %s certificate is not valid", (status) => {
    expect(hallmarkView({ ...base, cert: { ...cert, status } })).toMatchObject({ valid: false, state: "ready" });
  });
  it("no certificate: ready when certifiable, assessment when not", () => {
    expect(hallmarkView({ ...base, cert: null }).state).toBe("ready");
    expect(hallmarkView({ ...base, certifiable: false, cert: null }).state).toBe("assessment");
  });
});
