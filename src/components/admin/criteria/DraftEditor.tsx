"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { notify } from "@/components/shell/Notices";
import { validateFramework } from "@/engine/frameworks/validate";
import type { FrameworkDefinition } from "@/engine/types";
import { apiFetch, ApiClientError } from "@/lib/client/api";
import { DimensionEditor } from "./DimensionEditor";
import { FrameworkFields } from "./FrameworkFields";
import { GradeEditor } from "./GradeEditor";
import { IssueList } from "./IssueList";
import type { Errors } from "./inputs";

/** True while any number is empty or unreadable (held as NaN, which cannot be saved). */
const hasBlankNumber = (v: unknown): boolean =>
  typeof v === "number" ? !Number.isFinite(v) : Array.isArray(v) ? v.some(hasBlankNumber) : v && typeof v === "object" ? Object.values(v).some(hasBlankNumber) : false;

/** The draft scoring criteria as a form. Checks the draft as you type; Save stores it, Preview shows what it would change. */
export function DraftEditor({ initial, publishedVersions }: { initial: FrameworkDefinition; publishedVersions: string[] }) {
  const router = useRouter();
  const [def, setDef] = useState(initial);
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState("");

  const issues = useMemo(() => validateFramework(def, { publishedVersions }), [def, publishedVersions]);
  const errors = useMemo(() => {
    const out: Errors = {};
    for (const i of issues) out[i.path] ??= i.message;
    return out;
  }, [issues]);
  const dirty = JSON.stringify(def) !== saved;
  const blank = hasBlankNumber(def);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function save() {
    setBusy(true);
    setSaveError("");
    try {
      await apiFetch<{ issues: unknown[] }>("/api/v1/frameworks/draft", { method: "PUT", body: JSON.stringify({ definition: def }) });
      const stored = { ...def, version: def.version.trim() };
      setDef(stored);
      setSaved(JSON.stringify(stored));
      notify("Draft saved.");
    } catch (e) {
      setSaveError(e instanceof ApiClientError ? e.message : "The draft was not saved. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const previewBlocked = issues.length > 0 ? "Fix the problems listed above to preview." : dirty ? "Save your changes to preview." : "";

  return (
    <div className="grid gap-[22px]">
      <IssueList issues={issues} def={def} />
      <FrameworkFields def={def} errors={errors} onChange={setDef} />
      {def.dimensions.map((d, i) => (
        <DimensionEditor key={d.key} def={def} index={i} errors={errors} onChange={setDef} />
      ))}
      {def.grades.map((g, i) => (
        <GradeEditor key={g.key} def={def} index={i} errors={errors} onChange={setDef} />
      ))}
      <div className="sticky bottom-0 z-10 -mx-1 grid gap-2 rounded-[8px] bg-paper px-4 py-3 shadow-[0_0_0_1px_rgba(18,58,51,0.2),0_-8px_20px_-12px_rgba(18,58,51,0.3)]">
        {saveError && (
          <p role="alert" className="m-0 text-[13.5px] text-[#A85F33]">
            {saveError}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" className="btn btn-plate" disabled={busy || !dirty || blank} onClick={save}>
            {busy ? "Saving…" : "Save draft"}
          </button>
          <button type="button" className="btn btn-line" disabled={busy || issues.length > 0 || dirty} onClick={() => router.push("/admin/criteria/draft/preview")}>
            Preview changes
          </button>
          <p role="status" className="m-0 text-[13.5px] text-ink-2">
            {blank ? "Fill in the empty number fields to save." : dirty ? "Unsaved changes." : previewBlocked || "All changes saved."}
            {dirty && previewBlocked && !blank ? ` ${previewBlocked}` : ""}
          </p>
        </div>
      </div>
    </div>
  );
}
