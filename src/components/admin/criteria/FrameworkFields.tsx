"use client";

import { TextField, Toggle } from "@/components/hallmark/fields";
import { SectionTitle, Well } from "@/components/hallmark/ui";
import type { FrameworkDefinition } from "@/engine/types";
import { setAt } from "./edit";
import { fieldId, Group, NumField, type Errors } from "./inputs";

/** Version, name and validity, then the five dimension weights with their running total. */
export function FrameworkFields({ def, errors, onChange }: { def: FrameworkDefinition; errors: Errors; onChange: (d: FrameworkDefinition) => void }) {
  const total = def.dimensions.reduce((n, d) => n + (Number.isFinite(d.weight) ? d.weight : 0), 0);
  const ok = total === 100;
  return (
    <>
      <Well aria-label="Framework details">
        <SectionTitle>Framework</SectionTitle>
        <div className="grid gap-x-4 gap-y-3.5 min-[640px]:grid-cols-2 min-[1100px]:grid-cols-3">
          <TextField id={fieldId("version")} label="Version label" value={def.version} error={errors.version} hint="Shown as NSF v<label>. Type this again to publish." onChange={(v) => onChange(setAt(def, "version", v))} />
          <TextField id={fieldId("name")} label="Name" value={def.name} error={errors.name} onChange={(v) => onChange(setAt(def, "name", v))} />
          <NumField path="certificateValidityMonths" label="Certificate validity" value={def.certificateValidityMonths} unit="months" error={errors.certificateValidityMonths} hint="A whole number from 1 to 60." onChange={(v) => onChange(setAt(def, "certificateValidityMonths", v))} />
        </div>
        <div className="mt-4">
          <Toggle id={fieldId("sample")} label="Sample criteria" checked disabled onChange={() => undefined} hint="Stays on while certificates are specimens." />
        </div>
      </Well>

      <Well aria-label="Dimension weights">
        <SectionTitle note="The five dimensions must add up to 100%.">Dimension weights</SectionTitle>
        <Group path="dimensions" error={errors.dimensions}>
          <div className="mb-3.5 grid grid-cols-2 gap-x-4 gap-y-3.5 min-[640px]:grid-cols-3 min-[1100px]:grid-cols-5">
            {def.dimensions.map((d, i) => (
              <NumField key={d.key} path={`dimensions.${i}.weight`} label={d.label} value={d.weight} unit="%" error={errors[`dimensions.${i}.weight`]} onChange={(v) => onChange(setAt(def, `dimensions.${i}.weight`, v))} />
            ))}
          </div>
          <p role="status" className={`m-0 text-[14px] ${ok ? "text-ink-2" : "text-[#A85F33]"}`}>
            {ok ? "Total 100%" : `Total ${total}% — must be 100%`}
          </p>
        </Group>
      </Well>
    </>
  );
}
