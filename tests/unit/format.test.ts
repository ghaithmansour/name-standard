import { expect, test } from "vitest";
import { lowerFirst } from "@/lib/format";

test("lowerFirst lowers a leading capital word but keeps acronyms and symbols", () => {
  expect(lowerFirst("Evidence verified by manufacturer or lab")).toBe("evidence verified by manufacturer or lab");
  expect(lowerFirst("NPU ≥ 40 TOPS")).toBe("NPU ≥ 40 TOPS");
  expect(lowerFirst("TPM 2.0 or equivalent")).toBe("TPM 2.0 or equivalent");
  expect(lowerFirst("")).toBe("");
});
