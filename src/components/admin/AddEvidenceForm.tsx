"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { ErrorText, mapDetails, TextField, type FieldErrors, type FieldMeta } from "@/components/hallmark/fields";
import { notify } from "@/components/shell/Notices";
import { EVIDENCE_TYPE_LABEL } from "@/engine/labels";
import type { EvidenceType } from "@/engine/types";
import { apiFetch, ApiClientError } from "@/lib/client/api";

const FIELDS: Record<string, FieldMeta> = {
  type: { label: "Type" },
  title: { label: "Title" },
  issuer: { label: "Issuer" },
  url: { label: "URL" },
  sha256: { label: "SHA-256" },
  notes: { label: "Notes" },
};

/** Staff form that records a new evidence item for a device. It starts as submitted, waiting for a decision. */
export function AddEvidenceForm({ slug }: { slug: string }) {
  const router = useRouter();
  const id = useId().replace(/:/g, "");
  const [type, setType] = useState<EvidenceType>("spec_sheet");
  const [values, setValues] = useState({ title: "", issuer: "", url: "", sha256: "", notes: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof values) => (v: string) => setValues((s) => ({ ...s, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    const body: Record<string, string> = { type };
    for (const [k, v] of Object.entries(values)) if (v.trim()) body[k] = v.trim();
    try {
      await apiFetch(`/api/v1/devices/${encodeURIComponent(slug)}/evidence`, { method: "POST", body: JSON.stringify(body) });
      notify("Evidence added. It waits in the queue for a decision.");
      setValues({ title: "", issuer: "", url: "", sha256: "", notes: "" });
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError && Array.isArray(err.details)) setErrors(mapDetails(err.details, FIELDS));
      else setErrors({ _form: err instanceof ApiClientError ? err.message : "The evidence was not saved. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form aria-label="Add evidence" onSubmit={submit} noValidate className="grid gap-3 border-t border-pewter pt-4">
      <h3 className="m-0 text-[16px]">Add evidence</h3>
      <div>
        <label htmlFor={`${id}-type`} className="label">
          Type
        </label>
        <select id={`${id}-type`} className="field" value={type} onChange={(e) => setType(e.target.value as EvidenceType)}>
          {(Object.keys(EVIDENCE_TYPE_LABEL) as EvidenceType[]).map((t) => (
            <option key={t} value={t}>
              {EVIDENCE_TYPE_LABEL[t]}
            </option>
          ))}
        </select>
      </div>
      <TextField id={`${id}-title`} label="Title" value={values.title} onChange={set("title")} error={errors.title} />
      <TextField id={`${id}-issuer`} label="Issuer" value={values.issuer} onChange={set("issuer")} error={errors.issuer} />
      <TextField id={`${id}-url`} label="URL" value={values.url} onChange={set("url")} error={errors.url} hint="A link to the source document. Only http and https links are accepted." />
      <TextField id={`${id}-sha256`} label="SHA-256" value={values.sha256} onChange={set("sha256")} error={errors.sha256} hint="Optional. 64 hexadecimal characters." />
      <div>
        <label htmlFor={`${id}-notes`} className="label">
          Notes
        </label>
        <textarea id={`${id}-notes`} className="field min-h-[72px] resize-y" value={values.notes} onChange={(e) => set("notes")(e.target.value)} />
        <ErrorText id={`${id}-notes-error`}>{errors.notes}</ErrorText>
      </div>
      <ErrorText id={`${id}-form-error`}>{errors._form}</ErrorText>
      <div>
        <button type="submit" className="btn btn-plate" disabled={busy}>
          {busy ? "Adding…" : "Add evidence"}
        </button>
      </div>
    </form>
  );
}
