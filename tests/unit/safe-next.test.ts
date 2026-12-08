import { describe, expect, test } from "vitest";
import { safeNext } from "@/components/admin/safe-next";

describe("safeNext", () => {
  test("keeps a path inside the admin", () => {
    expect(safeNext("/admin/devices")).toBe("/admin/devices");
  });

  test.each([["//evil.com"], ["https://x"], ["/devices"], [undefined]])("sends %s to /admin", (raw) => {
    expect(safeNext(raw)).toBe("/admin");
  });
});
