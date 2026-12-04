import { expect, test } from "vitest";
import { NSF_1_0 } from "@/engine/frameworks/nsf-1.0";
import { bandRange, fmtDateTime, lowerFirst } from "@/lib/format";

test("lowerFirst lowers a leading capital word but keeps acronyms and symbols", () => {
  expect(lowerFirst("Evidence verified by manufacturer or lab")).toBe("evidence verified by manufacturer or lab");
  expect(lowerFirst("NPU ≥ 40 TOPS")).toBe("NPU ≥ 40 TOPS");
  expect(lowerFirst("TPM 2.0 or equivalent")).toBe("TPM 2.0 or equivalent");
  expect(lowerFirst("")).toBe("");
});

test("fmtDateTime prints day, month and time in UTC, with the year or seconds on request", () => {
  const at = "2026-12-04T09:05:07Z";
  expect(fmtDateTime(at)).toBe("4 Dec, 09:05");
  expect(fmtDateTime(at, { year: true })).toBe("4 Dec 2026, 09:05");
  expect(fmtDateTime(at, { seconds: true })).toBe("4 Dec, 09:05:07");
  // Late evening UTC stays on the same day whatever the server's time zone.
  expect(fmtDateTime("2026-12-04T23:30:00Z")).toBe("4 Dec, 23:30");
});

test("bandRange prints each grade's score range from the framework's bands, in any order", () => {
  const bands = NSF_1_0.grades.map((g) => ({ key: g.key, minScore: g.minScore }));
  expect(bandRange(bands, "platinum")).toBe("90–100");
  expect(bandRange(bands, "gold")).toBe("80–89.9");
  expect(bandRange(bands, "standard")).toBe("60–69.9");
  expect(bandRange(bands, "basic")).toBe("below 60");
  expect(bandRange([...bands].reverse(), "gold")).toBe("80–89.9");
  expect(bandRange([{ key: "gold", minScore: 82.5 }, { key: "basic", minScore: 0 }, { key: "platinum", minScore: 91 }], "gold")).toBe("82.5–90.9");
});
