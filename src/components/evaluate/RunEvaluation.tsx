"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { GRADE_LABEL } from "@/engine/labels";
import type { EvaluationResult, GradeKey } from "@/engine/types";
import { ApiClientError, apiFetch } from "@/lib/client/api";
import { fmtScore } from "@/lib/format";
import { notify } from "@/components/shell/Notices";

export interface RunOption {
  slug: string;
  name: string;
  score: number | null;
  grade: GradeKey | null;
}

interface RunResponse {
  evaluation: EvaluationResult & { id: string };
  previousGrade: GradeKey | null;
  gradeChanged: boolean;
}

/** Pick a device, re-run its evaluation against the active framework, then open the result. */
export function RunEvaluation({ devices, frameworkLabel }: { devices: RunOption[]; frameworkLabel: string }) {
  const router = useRouter();
  const id = useId();
  const [slug, setSlug] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!slug) {
      setError("Choose a device to evaluate, then run the evaluation.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await apiFetch<RunResponse>("/api/v1/evaluations", { method: "POST", body: JSON.stringify({ slug }) });
      const name = devices.find((d) => d.slug === slug)?.name ?? slug;
      const ev = r.evaluation;
      notify(
        r.gradeChanged && r.previousGrade
          ? `${name} re-evaluated: ${GRADE_LABEL[r.previousGrade]} → ${GRADE_LABEL[ev.awardedGrade]}, score ${fmtScore(ev.total)}.`
          : `${name} evaluated: score ${fmtScore(ev.total)}, ${GRADE_LABEL[ev.awardedGrade]} awarded.`,
      );
      router.push(`/devices/${slug}`);
    } catch (err) {
      setBusy(false);
      setError(err instanceof ApiClientError ? err.message : "The evaluation could not be run. Check your connection and try again.");
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-3">
      <div>
        <label htmlFor={`${id}-device`} className="label">
          Device to evaluate
        </label>
        <select
          id={`${id}-device`}
          className="field"
          value={slug}
          onChange={(e) => {
            setSlug(e.target.value);
            setError(null);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : `${id}-hint`}
        >
          <option value="">Choose a device…</option>
          {devices.map((d) => (
            <option key={d.slug} value={d.slug}>
              {d.name}
              {d.score !== null && d.grade ? ` — ${fmtScore(d.score)}, ${GRADE_LABEL[d.grade]}` : " — not yet evaluated"}
            </option>
          ))}
        </select>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="m-0 text-[13.5px] text-copper">
          {error}
        </p>
      ) : (
        <p id={`${id}-hint`} className="m-0 text-[13px] text-ink-3">
          Reads the device’s current specifications and evidence, scores it under {frameworkLabel} and opens the result.
        </p>
      )}
      <div>
        <button type="submit" className="btn btn-plate" disabled={busy} aria-busy={busy}>
          {busy ? "Evaluating…" : "Run evaluation"}
        </button>
      </div>
    </form>
  );
}
