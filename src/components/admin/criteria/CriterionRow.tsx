"use client";

import { CheckChips, TextField } from "@/components/hallmark/fields";
import { CATEGORY_LABEL } from "@/engine/labels";
import { SPEC_FIELDS } from "@/engine/spec-fields";
import type { CriterionDef, DeviceCategory, SpecSnapshot } from "@/engine/types";
import { fieldId, Group, NumField, SelectField, type Errors } from "./inputs";
import { NormalizerFields } from "./NormalizerFields";

const FIELD_OPTIONS = (Object.keys(SPEC_FIELDS) as (keyof SpecSnapshot)[]).map((k) => ({ value: k, label: `${SPEC_FIELDS[k].label} (${k})` }));
const CATEGORY_OPTIONS = (Object.keys(CATEGORY_LABEL) as DeviceCategory[]).map((k) => ({ value: k, label: CATEGORY_LABEL[k] }));

/** One criterion: what it reads, how much it counts and how the value scores. */
export function CriterionRow({
  path,
  c,
  number,
  count,
  errors,
  onChange,
  onChangeField,
  onMove,
  onRemove,
}: {
  path: string;
  c: CriterionDef;
  number: number;
  count: number;
  errors: Errors;
  onChange: (c: CriterionDef) => void;
  onChangeField: (field: keyof SpecSnapshot) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
}) {
  const e = (sub: string) => errors[`${path}.${sub}`];
  const name = c.label || `criterion ${number}`;
  return (
    <li className="grid gap-3.5 rounded-[8px] p-4 shadow-[inset_0_0_0_1px_rgba(18,58,51,0.16)]" aria-label={`Criterion ${number}: ${name}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-[17px]">
          <span className="font-engrave text-ink-3">{number}.</span> {name}
        </h3>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="btn btn-line btn-sm" disabled={number === 1} onClick={() => onMove(number - 2)}>
            Move up<span className="sr-only"> {name}</span>
          </button>
          <button type="button" className="btn btn-line btn-sm" disabled={number === count} onClick={() => onMove(number)}>
            Move down<span className="sr-only"> {name}</span>
          </button>
          <button type="button" className="btn btn-line btn-sm" onClick={onRemove}>
            Remove<span className="sr-only"> {name}</span>
          </button>
        </div>
      </div>
      <div className="grid gap-x-4 gap-y-3.5 min-[640px]:grid-cols-2 min-[1100px]:grid-cols-3">
        <TextField id={fieldId(`${path}.label`)} label="Label" value={c.label} error={e("label")} onChange={(v) => onChange({ ...c, label: v })} />
        <TextField id={fieldId(`${path}.key`)} label="Key" value={c.key} error={e("key")} hint="Lowercase letters, numbers and underscores. Unique across the framework." onChange={(v) => onChange({ ...c, key: v })} />
        <SelectField path={`${path}.field`} label="Spec field it reads" value={c.field} options={FIELD_OPTIONS} error={e("field")} onChange={(v) => onChangeField(v as keyof SpecSnapshot)} />
        <NumField path={`${path}.weight`} label="Weight in the dimension" value={c.weight} error={e("weight")} hint="A whole number. Weights are relative to the other criteria here." onChange={(v) => onChange({ ...c, weight: v })} />
        <TextField id={fieldId(`${path}.unit`)} label="Unit shown" value={c.unit ?? ""} hint="Optional, such as GB or hours." onChange={(v) => onChange({ ...c, unit: v === "" ? undefined : v })} />
      </div>
      <Group path={`${path}.appliesTo`} error={e("appliesTo")}>
        <CheckChips
          id={fieldId(`${path}.appliesTo-chips`)}
          legend="Applies to"
          hint="Tick none to apply to every category."
          options={CATEGORY_OPTIONS}
          value={c.appliesTo ?? []}
          onChange={(v) => onChange({ ...c, appliesTo: v.length === 0 ? undefined : v })}
        />
      </Group>
      <NormalizerFields path={`${path}.normalizer`} n={c.normalizer} field={c.field} unit={c.unit} errors={errors} onChange={(normalizer) => onChange({ ...c, normalizer })} />
    </li>
  );
}
