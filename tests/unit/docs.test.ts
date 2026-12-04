import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { FRAMEWORK_BEGIN, FRAMEWORK_END, renderFrameworkMarkdown } from "@/engine/frameworks/markdown";
import { frameworkChecksum, NSF_1_0 } from "@/engine/frameworks/nsf-1.0";

test("docs/METHODOLOGY.md framework tables match the framework data (run: npx tsx scripts/docs-framework.ts)", () => {
  const doc = readFileSync("docs/METHODOLOGY.md", "utf8");
  const section = doc.slice(doc.indexOf(FRAMEWORK_BEGIN) + FRAMEWORK_BEGIN.length, doc.indexOf(FRAMEWORK_END)).trim();
  expect(section).toBe(renderFrameworkMarkdown(NSF_1_0, frameworkChecksum(NSF_1_0)));
});
