"use client";

import { SectionTitle, Well } from "@/components/hallmark/ui";
import type { FrameworkDefinition } from "@/engine/types";
import { addCriterion, changeField, moveCriterion, removeCriterion, setAt } from "./edit";
import { CriterionRow } from "./CriterionRow";
import { Group, type Errors } from "./inputs";

/** One dimension: its criteria, in order. Its own weight is set with the other dimension weights above. */
export function DimensionEditor({ def, index, errors, onChange }: { def: FrameworkDefinition; index: number; errors: Errors; onChange: (d: FrameworkDefinition) => void }) {
  const d = def.dimensions[index];
  const base = `dimensions.${index}`;
  const sum = d.criteria.reduce((n, c) => n + (Number.isFinite(c.weight) ? c.weight : 0), 0);
  return (
    <Well aria-label={`${d.label} dimension`}>
      <SectionTitle note={`${Number.isFinite(d.weight) ? d.weight : "?"}% of the total score`}>{d.label}</SectionTitle>
      <Group path={`${base}.criteria`} error={errors[`${base}.criteria`]} className="mb-3">
        <p className="m-0 text-[13.5px] text-ink-2">
          {d.criteria.length} {d.criteria.length === 1 ? "criterion" : "criteria"}, weights adding up to {sum}.
        </p>
      </Group>
      <ol className="m-0 grid list-none gap-3.5 p-0">
        {d.criteria.map((c, j) => (
          <CriterionRow
            // Rows are identified by position: a key being typed must not remount the row.
            key={j}
            path={`${base}.criteria.${j}`}
            c={c}
            number={j + 1}
            count={d.criteria.length}
            errors={errors}
            onChange={(next) => onChange(setAt(def, `${base}.criteria.${j}`, next))}
            onChangeField={(field) => onChange(changeField(def, index, j, field))}
            onMove={(to) => onChange(moveCriterion(def, index, j, to))}
            onRemove={() => onChange(removeCriterion(def, index, j))}
          />
        ))}
      </ol>
      <button type="button" className="btn btn-line mt-3.5" onClick={() => onChange(addCriterion(def, index))}>
        Add a criterion<span className="sr-only"> to {d.label}</span>
      </button>
    </Well>
  );
}
