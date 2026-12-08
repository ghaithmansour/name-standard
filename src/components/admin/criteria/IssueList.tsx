"use client";

import type { FrameworkIssue } from "@/engine/frameworks/validate";
import type { FrameworkDefinition } from "@/engine/types";
import { fieldId } from "./inputs";

const FOCUSABLE = "input:not([disabled]), select, textarea, button:not([disabled])";

/** Focus the field for a path; a path without its own control falls back to the nearest group above it. */
export function focusField(path: string) {
  const parts = path.split(".");
  while (parts.length > 0) {
    const el = document.getElementById(fieldId(parts.join(".")));
    if (el) {
      const target = el.matches(FOCUSABLE) ? el : (el.querySelector<HTMLElement>(FOCUSABLE) ?? el);
      if (target === el) el.tabIndex = -1;
      target.scrollIntoView({ block: "center" });
      target.focus({ preventScroll: true });
      return;
    }
    parts.pop();
  }
}

/** Where a problem is, in words: "Hardware › Peak CPU clock". */
function where(path: string, def: FrameworkDefinition): string {
  const p = path.split(".");
  const out: string[] = [];
  if (p[0] === "dimensions" && p[1] !== undefined) {
    const d = def.dimensions[Number(p[1])];
    out.push(d?.label ?? "Dimensions");
    if (p[2] === "criteria" && p[3] !== undefined) out.push(d?.criteria[Number(p[3])]?.label || `Criterion ${Number(p[3]) + 1}`);
    else if (p[2] === "weight") out.push("Weight");
  } else if (p[0] === "dimensions") out.push("Dimension weights");
  else if (p[0] === "grades" && p[1] !== undefined) {
    const g = def.grades[Number(p[1])];
    out.push(g?.label ?? "Grades");
    if (p[2] === "gates" && p[3] !== undefined) out.push(g?.gates[Number(p[3])]?.label || `Requirement ${Number(p[3]) + 1}`);
  } else if (p[0] === "grades") out.push("Grades");
  else out.push({ version: "Version label", name: "Name", certificateValidityMonths: "Certificate validity", sample: "Sample criteria" }[p[0]] ?? p[0]);
  return out.join(" › ");
}

/** Every problem with the draft, each a link that focuses the field it is about. */
export function IssueList({ issues, def }: { issues: FrameworkIssue[]; def: FrameworkDefinition }) {
  if (issues.length === 0)
    return (
      <p role="status" className="m-0 rounded-[6px] px-4 py-3 text-[14px] text-ink-2 shadow-[inset_0_0_0_1px_rgba(18,58,51,0.28)]">
        No problems found. This draft can be previewed.
      </p>
    );
  return (
    <section aria-label="Problems to fix" className="rounded-[6px] bg-[#fbf1ea] px-4 py-3 text-[13.5px] text-[#6e3816] shadow-[inset_0_0_0_1px_#A85F33]">
      <h2 className="m-0 mb-1.5 text-[16px]">
        {issues.length} {issues.length === 1 ? "problem" : "problems"} to fix before previewing or publishing
      </h2>
      <ol className="m-0 grid list-decimal gap-1 pl-5">
        {issues.map((i, n) => (
          <li key={`${i.path}-${n}`}>
            <a
              href={`#${fieldId(i.path)}`}
              className="underline underline-offset-2"
              onClick={(ev) => {
                ev.preventDefault();
                focusField(i.path);
              }}
            >
              {where(i.path, def)}
            </a>
            : {i.message}
          </li>
        ))}
      </ol>
    </section>
  );
}
