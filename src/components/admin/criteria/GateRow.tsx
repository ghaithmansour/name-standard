"use client";

import { CheckChips, TextField } from "@/components/hallmark/fields";
import { EVIDENCE_LEVEL_LABEL, EVIDENCE_TYPE_LABEL } from "@/engine/labels";
import { SPEC_FIELDS, type FieldKind } from "@/engine/spec-fields";
import { DIMENSION_ORDER, EVIDENCE_TYPES, type EvidenceType, type GateDef, type SpecSnapshot } from "@/engine/types";
import { useState } from "react";
import { parseValueList } from "./edit";
import { fieldId, Group, NumField, SelectField, type Errors } from "./inputs";

export const GATE_KIND_LABEL: Record<GateDef["kind"], string> = {
  dimension_min: "Dimension score at least",
  spec_min: "Spec value at least",
  spec_true: "Spec must be yes",
  spec_in: "Spec must be one of",
  evidence: "Evidence verified",
};

const DIMENSION_LABEL: Record<(typeof DIMENSION_ORDER)[number], string> = { hardware: "Hardware", ai: "AI", security: "Security", manageability: "Manageability", usability: "Usability" };
const LEVELS = ["submitted", "manufacturer", "lab"] as const;

const fieldOptions = (kinds: FieldKind[]) =>
  (Object.keys(SPEC_FIELDS) as (keyof SpecSnapshot)[]).filter((k) => kinds.includes(SPEC_FIELDS[k].kind)).map((k) => ({ value: k, label: `${SPEC_FIELDS[k].label} (${k})` }));

/** One requirement of a grade, with the fields its kind needs. */
export function GateRow({ path, gate, number, errors, onChange, onRemove }: { path: string; gate: GateDef; number: number; errors: Errors; onChange: (g: GateDef) => void; onRemove: () => void }) {
  const e = (sub: string) => errors[`${path}.${sub}`];
  const name = gate.label || `requirement ${number}`;
  return (
    <li className="grid gap-3 rounded-[8px] p-3.5 shadow-[inset_0_0_0_1px_rgba(18,58,51,0.16)]" aria-label={`Requirement ${number}: ${name}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="m-0 text-[15px] font-semibold text-ink">{GATE_KIND_LABEL[gate.kind]}</h4>
        <button type="button" className="btn btn-line btn-sm" onClick={onRemove}>
          Remove<span className="sr-only"> {name}</span>
        </button>
      </div>
      <div className="grid gap-x-4 gap-y-3.5 min-[640px]:grid-cols-2 min-[1100px]:grid-cols-3">
        <TextField id={fieldId(`${path}.label`)} label="Label shown to readers" value={gate.label} error={e("label")} onChange={(v) => onChange({ ...gate, label: v })} />
        {gate.kind === "dimension_min" && (
          <>
            <SelectField path={`${path}.dimension`} label="Dimension" value={gate.dimension} error={e("dimension")} options={DIMENSION_ORDER.map((k) => ({ value: k, label: DIMENSION_LABEL[k] }))} onChange={(v) => onChange({ ...gate, dimension: v as typeof gate.dimension })} />
            <NumField path={`${path}.min`} label="Minimum score" value={gate.min} unit="/ 100" error={e("min")} onChange={(v) => onChange({ ...gate, min: v })} />
          </>
        )}
        {gate.kind === "spec_min" && (
          <>
            <SelectField
              path={`${path}.field`}
              label="Spec field"
              value={gate.field}
              error={e("field")}
              options={fieldOptions(["number"])}
              onChange={(v) => onChange({ ...gate, field: v as keyof SpecSnapshot, unit: SPEC_FIELDS[v as keyof SpecSnapshot]?.unit })}
            />
            <NumField path={`${path}.min`} label="Minimum value" value={gate.min} unit={gate.unit} error={e("min")} onChange={(v) => onChange({ ...gate, min: v })} />
          </>
        )}
        {gate.kind === "spec_true" && (
          <SelectField path={`${path}.field`} label="Spec field" value={gate.field} error={e("field")} options={fieldOptions(["boolean"])} onChange={(v) => onChange({ ...gate, field: v as keyof SpecSnapshot })} />
        )}
        {gate.kind === "spec_in" && (
          <SelectField path={`${path}.field`} label="Spec field" value={gate.field} error={e("field")} options={fieldOptions(["enum", "text"])} onChange={(v) => onChange({ ...gate, field: v as keyof SpecSnapshot, values: [] })} />
        )}
        {gate.kind === "evidence" && (
          <SelectField
            path={`${path}.minLevel`}
            label="Each type verified at least"
            value={gate.minLevel}
            options={LEVELS.map((l) => ({ value: l, label: EVIDENCE_LEVEL_LABEL[l] }))}
            onChange={(v) => onChange({ ...gate, minLevel: v as typeof gate.minLevel })}
          />
        )}
      </div>
      {gate.kind === "spec_in" && (
        <Group path={`${path}.values`} error={e("values")}>
          {SPEC_FIELDS[gate.field]?.values ? (
            <CheckChips
              id={fieldId(`${path}.values-chips`)}
              legend="Accepted values"
              options={SPEC_FIELDS[gate.field].values!.map((v) => ({ value: v, label: v }))}
              value={gate.values}
              onChange={(values) => onChange({ ...gate, values })}
            />
          ) : (
            <ValuesText path={`${path}.values-text`} values={gate.values} onChange={(values) => onChange({ ...gate, values })} />
          )}
        </Group>
      )}
      {gate.kind === "evidence" && (
        <Group path={`${path}.types`} error={e("types")}>
          <CheckChips
            id={fieldId(`${path}.types-chips`)}
            legend="Evidence types that must all meet this"
            options={EVIDENCE_TYPES.map((t) => ({ value: t, label: EVIDENCE_TYPE_LABEL[t] }))}
            value={gate.types}
            onChange={(types: EvidenceType[]) => onChange({ ...gate, types })}
          />
        </Group>
      )}
    </li>
  );
}


/** Comma-separated values. The raw text stays as typed; the gate stores each value trimmed, without empties. */
function ValuesText({ path, values, onChange }: { path: string; values: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(values.join(", "));
  return (
    <TextField
      id={fieldId(path)}
      label="Accepted values"
      value={text}
      hint="Separate values with commas. Spaces around a value are ignored."
      onChange={(t) => {
        setText(t);
        onChange(parseValueList(t));
      }}
    />
  );
}
