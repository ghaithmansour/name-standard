/** Regenerates the framework tables in docs/METHODOLOGY.md from the framework data. */
import { readFileSync, writeFileSync } from "node:fs";
import { frameworkChecksum, NSF_1_0 } from "../src/engine/frameworks/nsf-1.0";
import { FRAMEWORK_BEGIN, FRAMEWORK_END, renderFrameworkMarkdown } from "../src/engine/frameworks/markdown";

const file = "docs/METHODOLOGY.md";
const doc = readFileSync(file, "utf8");
const start = doc.indexOf(FRAMEWORK_BEGIN);
const end = doc.indexOf(FRAMEWORK_END);
if (start === -1 || end === -1) throw new Error(`Markers not found in ${file}`);
const body = renderFrameworkMarkdown(NSF_1_0, frameworkChecksum(NSF_1_0));
writeFileSync(file, `${doc.slice(0, start + FRAMEWORK_BEGIN.length)}\n${body}\n${doc.slice(end)}`);
console.log(`Updated framework tables in ${file}.`);
