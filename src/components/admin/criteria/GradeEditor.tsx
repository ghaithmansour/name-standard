"use client";

import { useState } from "react";
import { Toggle } from "@/components/hallmark/fields";
import { SectionTitle, Well } from "@/components/hallmark/ui";
import type { FrameworkDefinition, GateDef } from "@/engine/types";
import { addGate, removeGate, setAt } from "./edit";
import { GATE_KIND_LABEL, GateRow } from "./GateRow";
import { fieldId, NumField, SelectField, type Errors } from "./inputs";

const KINDS = Object.keys(GATE_KIND_LABEL) as GateDef["kind"][];

/** One grade: its minimum score, whether it can be certified, and its requirements. */
export function GradeEditor({ def, index, errors, onChange }: { def: FrameworkDefinition; index: number; errors: Errors; onChange: (d: FrameworkDefinition) => void }) {
  const g = def.grades[index];
  const base = `grades.${index}`;
  const basic = g.key === "basic";
  const [kind, setKind] = useState<GateDef["kind"]>("spec_min");
  return (
    <Well aria-label={`${g.label} grade`}>
      <SectionTitle note={basic ? "The floor: every device is at least Basic." : undefined}>{g.label}</SectionTitle>
      <div className="grid items-start gap-x-4 gap-y-3.5 min-[640px]:grid-cols-2 min-[1100px]:grid-cols-3">
        <NumField path={`${base}.minScore`} label="Minimum score" value={g.minScore} unit="/ 100" disabled={basic} hint={basic ? "Fixed at 0." : undefined} error={errors[`${base}.minScore`]} onChange={(v) => onChange(setAt(def, `${base}.minScore`, v))} />
        <div className="min-[640px]:pt-[26px]">
          <Toggle
            id={fieldId(`${base}.certifiable`)}
            label="Certifiable"
            checked={g.certifiable}
            disabled={basic}
            hint={basic ? "Basic is an assessment only." : "Devices at this grade can be issued a certificate."}
            onChange={(v) => onChange(setAt(def, `${base}.certifiable`, v))}
          />
        </div>
      </div>
      <h3 className="mt-5 mb-2.5 text-[17px]">Requirements beyond the score</h3>
      {g.gates.length === 0 ? (
        <p className="m-0 mb-3 text-[13.5px] text-ink-2">None. The score alone decides this grade.</p>
      ) : (
        <ol className="m-0 mb-3 grid list-none gap-3 p-0">
          {g.gates.map((gate, k) => (
            <GateRow key={k} path={`${base}.gates.${k}`} gate={gate} number={k + 1} errors={errors} onChange={(next) => onChange(setAt(def, `${base}.gates.${k}`, next))} onRemove={() => onChange(removeGate(def, index, k))} />
          ))}
        </ol>
      )}
      <div className="flex flex-wrap items-end gap-2.5">
        <SelectField path={`${base}.addgate`} label="Kind of requirement" value={kind} options={KINDS.map((k) => ({ value: k, label: GATE_KIND_LABEL[k] }))} onChange={(v) => setKind(v as GateDef["kind"])} className="min-w-[240px]" />
        <button type="button" className="btn btn-line" onClick={() => onChange(addGate(def, index, kind))}>
          Add requirement<span className="sr-only"> to {g.label}</span>
        </button>
      </div>
    </Well>
  );
}
