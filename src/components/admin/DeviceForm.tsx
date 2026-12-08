"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ErrorSummary, ErrorText, mapDetails, TextField, type FieldErrors, type FieldMeta } from "@/components/hallmark/fields";
import { SectionTitle, Well } from "@/components/hallmark/ui";
import { notify } from "@/components/shell/Notices";
import { GRADE_LABEL } from "@/engine/labels";
import { SPEC_FIELDS, scoredFieldsChanged } from "@/engine/spec-fields";
import type { GradeKey } from "@/engine/types";
import { apiFetch, ApiClientError } from "@/lib/client/api";
import { slugify } from "@/lib/format";
import {
  BOOL_CHOICES,
  CATEGORY_OPTIONS,
  CONFIDENCE_OPTIONS,
  SPEC_GROUPS,
  snapshotOf,
  toDeviceInput,
  type DeviceFormValues,
  type SpecFormField,
  type VendorOption,
} from "./device-form";

const NEW_MAKER = "__new";

const FIELD_META: Record<string, FieldMeta> = {
  slug: { label: "Slug" },
  name: { label: "Name" },
  model: { label: "Model" },
  category: { label: "Category" },
  releaseYear: { label: "Release year" },
  os: { label: "Operating system" },
  config: { label: "Configuration" },
  priceUsd: { label: "Price", unit: "usd" },
  priceDate: { label: "Price month" },
  priceSourceUrl: { label: "Price source" },
  priceNote: { label: "Price note" },
  summary: { label: "Summary" },
  "vendor.id": { label: "Maker" },
  "vendor.name": { label: "Maker name" },
  "vendor.website": { label: "Maker website" },
  "spec.confidence": { label: "Confidence" },
  "spec.confidenceNote": { label: "Confidence note" },
  "spec.sourceUrls": { label: "Sources" },
};
for (const g of SPEC_GROUPS)
  for (const f of g.fields) FIELD_META[`spec.${f.key}`] = { label: f.label, unit: f.unit && f.unit !== "usd" ? ` ${f.unit}` : undefined };

const fid = (base: string, path: string) => `${base}-${path.replace(/\./g, "-")}`;

function Select({
  id,
  label,
  value,
  onChange,
  options,
  error,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  error?: string;
  hint?: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <select
        id={id}
        name={id}
        className="field max-[759px]:text-[16px]"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hint && !error ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 mb-0 text-[12.5px] leading-snug text-ink-3">
          {hint}
        </p>
      )}
      <ErrorText id={`${id}-error`}>{error}</ErrorText>
    </div>
  );
}

function TextArea({ id, label, value, onChange, error, hint }: { id: string; label: string; value: string; onChange: (v: string) => void; error?: string; hint?: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <textarea
        id={id}
        name={id}
        className="field min-h-[84px] resize-y max-[759px]:text-[16px]"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hint && !error ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined}
      />
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 mb-0 text-[12.5px] leading-snug text-ink-3">
          {hint}
        </p>
      )}
      <ErrorText id={`${id}-error`}>{error}</ErrorText>
    </div>
  );
}

const GRID = "grid gap-x-4 gap-y-3.5 min-[640px]:grid-cols-2 min-[1100px]:grid-cols-3";

type Props = {
  vendors: VendorOption[];
  initial: DeviceFormValues;
} & ({ mode: "create" } | { mode: "edit"; slug: string; deviceName: string });

/** Staff form to add a device or edit one. The address (slug) is chosen once, at creation. */
export function DeviceForm(props: Props) {
  const { vendors, initial } = props;
  const router = useRouter();
  const base = useId().replace(/:/g, "");
  const [v, setV] = useState<DeviceFormValues>(initial);
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [addingMaker, setAddingMaker] = useState(initial.vendorId === "" && initial.newVendorName !== "");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const summaryId = `${base}-summary`;
  const summaryRef = useRef<HTMLDivElement>(null);

  const set = <K extends keyof DeviceFormValues>(k: K, value: DeviceFormValues[K]) => setV((s) => ({ ...s, [k]: value }));
  const setSpec = (k: string, value: string) => setV((s) => ({ ...s, spec: { ...s.spec, [k]: value } }));
  const setUrl = (i: number, value: string) => setV((s) => ({ ...s, sourceUrls: s.sourceUrls.map((u, j) => (j === i ? value : u)) }));
  const onName = (value: string) => {
    setV((s) => ({ ...s, name: value }));
    if (!slugTouched) setSlug(slugify(value));
  };

  const scoredLabels = useMemo(() => {
    if (props.mode !== "edit") return [];
    return scoredFieldsChanged(snapshotOf(initial), snapshotOf(v)).map((k) => SPEC_FIELDS[k].label);
  }, [props.mode, initial, v]);

  const err = (path: string) => errors[path];

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!addingMaker && !v.vendorId) {
      setErrors({ "vendor.id": "Choose the maker, or pick Add a maker… to enter a new one." });
      setTimeout(() => document.getElementById(fid(base, "maker"))?.focus(), 0);
      return;
    }
    setBusy(true);
    setErrors({});
    const body = toDeviceInput(v);
    // Per-source messages ("spec.sourceUrls.1") are registered for the rows on screen.
    const meta: Record<string, FieldMeta> = { ...FIELD_META };
    v.sourceUrls.forEach((_, i) => (meta[`spec.sourceUrls.${i}`] = { label: `Source ${i + 1}` }));
    try {
      if (props.mode === "create") {
        await apiFetch("/api/v1/devices", { method: "POST", body: JSON.stringify({ slug, ...body }) });
        notify("Saved.");
        router.push(`/admin/devices/${slug}`);
      } else {
        const out = await apiFetch<{ scoredChange: boolean; before: { score: number; grade: GradeKey } | null; after: { score: number; grade: GradeKey } | null }>(
          `/api/v1/devices/${encodeURIComponent(props.slug)}`,
          { method: "PATCH", body: JSON.stringify(body) },
        );
        if (out.scoredChange && out.after) {
          const to = `${out.after.score.toFixed(1)} (${GRADE_LABEL[out.after.grade]})`;
          notify(out.before ? `Saved. Re-scored ${out.before.score.toFixed(1)} → ${to}.` : `Saved. Scored ${to}.`);
        } else notify("Saved.");
        router.push(`/admin/devices/${props.slug}`);
      }
    } catch (x) {
      if (x instanceof ApiClientError && Array.isArray(x.details) && x.details.length) setErrors(mapDetails(x.details, meta));
      else setErrors({ _form: x instanceof ApiClientError ? x.message : "The device was not saved. Check your connection and try again." });
      setBusy(false);
      setTimeout(() => summaryRef.current?.querySelector<HTMLElement>("[role=alert]")?.focus() ?? document.getElementById(summaryId)?.focus(), 0);
    }
  }

  const makerOptions = [{ value: "", label: "Choose a maker…" }, ...vendors.map((m) => ({ value: m.id, label: m.name })), { value: NEW_MAKER, label: "Add a maker…" }];

  const specField = (f: SpecFormField) => {
    const id = fid(base, `spec.${f.key}`);
    const e = err(`spec.${f.key}`);
    if (f.kind === "bool") return <Select key={f.key} id={id} label={f.label} value={v.spec[f.key]} onChange={(x) => setSpec(f.key, x)} options={BOOL_CHOICES} error={e} />;
    if (f.kind === "enum")
      return (
        <Select
          key={f.key}
          id={id}
          label={f.label}
          value={v.spec[f.key]}
          onChange={(x) => setSpec(f.key, x)}
          options={f.required ? f.options! : [{ value: "", label: "Not stated" }, ...f.options!]}
          error={e}
        />
      );
    return (
      <TextField
        key={f.key}
        id={id}
        label={f.label}
        value={v.spec[f.key]}
        onChange={(x) => setSpec(f.key, x)}
        error={e}
        inputMode={f.kind === "int" ? "numeric" : f.kind === "num" ? "decimal" : "text"}
        suffix={f.unit}
      />
    );
  };

  return (
    <form aria-label={props.mode === "create" ? "New device" : "Edit device"} onSubmit={submit} noValidate className="grid gap-[22px]">
      <div ref={summaryRef}>
        <ErrorSummary id={summaryId} errors={errors} />
      </div>

      <Well aria-labelledby={`${base}-identity`}>
        <SectionTitle>
          <span id={`${base}-identity`}>Identity</span>
        </SectionTitle>
        <div className={GRID}>
          <Select
            id={fid(base, "maker")}
            label="Maker"
            value={addingMaker ? NEW_MAKER : v.vendorId}
            onChange={(x) => {
              setAddingMaker(x === NEW_MAKER);
              set("vendorId", x === NEW_MAKER ? "" : x);
            }}
            options={makerOptions}
            error={err("vendor.id")}
          />
          {addingMaker && (
            <>
              <TextField id={fid(base, "vendor.name")} label="Maker name" value={v.newVendorName} onChange={(x) => set("newVendorName", x)} error={err("vendor.name")} />
              <TextField
                id={fid(base, "vendor.website")}
                label="Maker website"
                value={v.newVendorWebsite}
                onChange={(x) => set("newVendorWebsite", x)}
                error={err("vendor.website")}
                hint="Optional. Starts with https://"
              />
            </>
          )}
          <TextField id={fid(base, "name")} label="Name" value={v.name} onChange={onName} error={err("name")} hint="The product name people know it by, such as HP EliteBook X G1a 14." />
          <TextField id={fid(base, "model")} label="Model" value={v.model} onChange={(x) => set("model", x)} error={err("model")} />
          {props.mode === "create" && (
            <TextField
              id={fid(base, "slug")}
              label="Slug"
              value={slug}
              onChange={(x) => {
                setSlug(x);
                setSlugTouched(true);
              }}
              error={err("slug")}
              hint="Used in the device's web address and certificate links. It can't be changed later."
            />
          )}
          <Select id={fid(base, "category")} label="Category" value={v.category} onChange={(x) => set("category", x)} options={CATEGORY_OPTIONS} error={err("category")} />
          <TextField id={fid(base, "releaseYear")} label="Release year" value={v.releaseYear} onChange={(x) => set("releaseYear", x)} error={err("releaseYear")} inputMode="numeric" placeholder="2025" />
          <TextField id={fid(base, "os")} label="Operating system" value={v.os} onChange={(x) => set("os", x)} error={err("os")} placeholder="Windows 11 Pro" />
          <TextField id={fid(base, "config")} label="Configuration" value={v.config} onChange={(x) => set("config", x)} error={err("config")} hint="Optional. The exact build the specifications and price describe." className="min-[640px]:col-span-2" />
        </div>
      </Well>

      <Well aria-labelledby={`${base}-price`}>
        <SectionTitle>
          <span id={`${base}-price`}>Price</span>
        </SectionTitle>
        <div className={GRID}>
          <TextField id={fid(base, "priceUsd")} label="Price" value={v.priceUsd} onChange={(x) => set("priceUsd", x)} error={err("priceUsd")} inputMode="numeric" prefix="US$" hint="Whole US dollars." />
          <TextField id={fid(base, "priceDate")} label="Price month" value={v.priceDate} onChange={(x) => set("priceDate", x)} error={err("priceDate")} placeholder="2025-06" hint="The month the price was checked, as YYYY-MM." />
          <TextField id={fid(base, "priceSourceUrl")} label="Price source" value={v.priceSourceUrl} onChange={(x) => set("priceSourceUrl", x)} error={err("priceSourceUrl")} hint="Optional. A link starting with https://" />
          <TextArea id={fid(base, "priceNote")} label="Price note" value={v.priceNote} onChange={(x) => set("priceNote", x)} error={err("priceNote")} hint="Optional. For example, a review-unit price or a list price." />
        </div>
      </Well>

      <Well aria-labelledby={`${base}-summary-title`}>
        <SectionTitle>
          <span id={`${base}-summary-title`}>Summary</span>
        </SectionTitle>
        <TextArea id={fid(base, "summary")} label="Summary" value={v.summary} onChange={(x) => set("summary", x)} error={err("summary")} hint="Optional. One or two plain sentences shown on the device page." />
      </Well>

      <Well aria-labelledby={`${base}-specs`}>
        <SectionTitle note="Leave a figure blank, or choose Not stated, when the source does not give it.">
          <span id={`${base}-specs`}>Specifications</span>
        </SectionTitle>
        <div className="grid gap-6">
          {SPEC_GROUPS.map((g) => (
            <fieldset key={g.title} className="m-0 min-w-0 border-0 p-0">
              <legend className="mb-2.5 p-0 font-engrave text-[16px] text-ink">{g.title}</legend>
              <div className={GRID}>{g.fields.map(specField)}</div>
            </fieldset>
          ))}
        </div>
      </Well>

      <Well aria-labelledby={`${base}-sources`}>
        <SectionTitle>
          <span id={`${base}-sources`}>Sources and confidence</span>
        </SectionTitle>
        <div className="grid gap-4">
          <div className="grid gap-3">
            <p className="m-0 text-[13.5px] text-ink-2">Add at least one link to where the specifications come from. Only http and https links are accepted.</p>
            {v.sourceUrls.map((u, i) => (
              <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                <TextField id={fid(base, `source-${i}`)} label={`Source URL ${i + 1}`} value={u} onChange={(x) => setUrl(i, x)} error={err(`spec.sourceUrls.${i}`) ?? (i === 0 ? err("spec.sourceUrls") : undefined)} placeholder="https://" />
                {v.sourceUrls.length > 1 && (
                  <button type="button" className="btn btn-line mt-[26px]" onClick={() => set("sourceUrls", v.sourceUrls.filter((_, j) => j !== i))}>
                    Remove<span className="sr-only"> source {i + 1}</span>
                  </button>
                )}
              </div>
            ))}
            <div>
              <button type="button" className="btn btn-line" onClick={() => set("sourceUrls", [...v.sourceUrls, ""])}>
                Add a source
              </button>
            </div>
          </div>
          <div className={GRID}>
            <Select id={fid(base, "confidence")} label="Confidence" value={v.confidence} onChange={(x) => set("confidence", x)} options={CONFIDENCE_OPTIONS} error={err("spec.confidence")} hint="How far these specifications can be trusted." />
            <TextArea id={fid(base, "confidenceNote")} label="Confidence note" value={v.confidenceNote} onChange={(x) => set("confidenceNote", x)} error={err("spec.confidenceNote")} hint="Optional. What was inferred or could not be checked." />
          </div>
        </div>
      </Well>

      <div className="grid gap-3">
        {props.mode === "edit" && (
          <p role="status" className="m-0 rounded-[6px] px-4 py-3 text-[14px] text-ink-2 shadow-[inset_0_0_0_1px_rgba(18,58,51,0.28)]">
            {scoredLabels.length > 0 ? `This change affects scoring: ${scoredLabels.join(", ")}. The device will be re-scored.` : "This change doesn't affect scoring."}
          </p>
        )}
        <div className="flex flex-wrap gap-2.5">
          <button type="submit" className="btn btn-plate" disabled={busy}>
            {busy ? "Saving…" : props.mode === "create" ? "Add device" : "Save changes"}
          </button>
          <a href={props.mode === "edit" ? `/admin/devices/${props.slug}` : "/admin/devices"} className="btn btn-line">
            Cancel
          </a>
        </div>
      </div>
    </form>
  );
}
