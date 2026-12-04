import { describe, expect, test } from "vitest";
import { TRAY_LIMIT, trayReducer } from "@/lib/client/compare-tray";

describe("trayReducer", () => {
  test("adds a device", () => {
    expect(trayReducer([], { type: "add", slug: "a" })).toEqual({ state: ["a"] });
  });

  test("refuses a duplicate without changing the tray", () => {
    expect(trayReducer(["a"], { type: "add", slug: "a" })).toEqual({ state: ["a"], error: "This device is already in the comparison." });
  });

  test(`refuses a device beyond the limit of ${TRAY_LIMIT}`, () => {
    const full = ["a", "b", "c", "d"];
    expect(trayReducer(full, { type: "add", slug: "e" })).toEqual({ state: full, error: "The comparison holds 4 devices. Remove one first." });
  });

  test("removes a device and clears the tray", () => {
    expect(trayReducer(["a", "b"], { type: "remove", slug: "a" })).toEqual({ state: ["b"] });
    expect(trayReducer(["a", "b"], { type: "clear" })).toEqual({ state: [] });
  });

  test("ignores malformed stored values", () => {
    expect(trayReducer(["a", 3 as unknown as string, "a"], { type: "remove", slug: "zzz" })).toEqual({ state: ["a"] });
  });
});
