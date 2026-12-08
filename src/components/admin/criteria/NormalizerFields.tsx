"use client";

import { SelectField, NumField, fieldId, Group, type Errors } from "./inputs";
import { NORMALIZERS_FOR, SPEC_FIELDS } from "@/engine/spec-fields";
import type { Normalizer, SpecSnapshot } from "@/engine/types";
import { defaultNormalizer } from "./edit";

const KIND_LABEL: Record<Normalizer["kind"], string> = {
  linear: "Even steps between a minimum and a maximum",
  log: "Each doubling adds the same points (log scale)",
  inverse_linear: "Lower is better (even steps)",
  step: "Points by threshold",
  boolean: "Yes scores 100, no scores 0",
  present: "Any value scores 100, none scores 0",
  enum_map: "Points for each named value",
};

const isCurve = (n: Normalizer): n is Extract<Normalizer, { min: number }> => n.kind === "linear" || n.kind === "log" || n.kind === "inverse_linear";

/** How one criterion turns a spec value into a 0 to 100 score. The choices depend on the kind of field it reads. */
export function NormalizerFields({
  path,
  n,
  field,
  unit,
  errors,
  onChange,
}: {
  path: string;
  n: Normalizer;
  field: keyof SpecSnapshot;
  unit?: string;
  errors: Errors;
  onChange: (n: Normalizer) => void;
}) {
  const info = SPEC_FIELDS[field];
  const allowed = NORMALIZERS_FOR[info?.kind ?? "number"];
  const e = (sub: string) => errors[`${path}.${sub}`];

  const changeKind = (kind: Normalizer["kind"]) => {
    if (kind === n.kind) return;
    const fresh = defaultNormalizer(kind);
    // Moving between the curve kinds keeps the numbers already entered.
    onChange(isCurve(n) && isCurve(fresh) && (kind !== "log" || n.min > 0) ? ({ kind: kind as "linear" | "log" | "inverse_linear", min: n.min, max: n.max } as Normalizer) : fresh);
  };

  return (
    <div className="grid gap-3 rounded-[6px] p-3 shadow-[inset_0_0_0_1px_rgba(18,58,51,0.14)]">
      <SelectField
        path={`${path}.kind`}
        label="How the value scores"
        value={n.kind}
        onChange={(v) => changeKind(v as Normalizer["kind"])}
        options={(allowed.includes(n.kind) ? allowed : [n.kind, ...allowed]).map((k) => ({ value: k, label: KIND_LABEL[k] }))}
        error={e("kind")}
      />
      {isCurve(n) && (
        <div className="grid grid-cols-2 gap-3">
          <NumField path={`${path}.min`} label={n.kind === "inverse_linear" ? "Best value (scores 100)" : "Lowest value (scores 0)"} value={n.min} unit={unit} error={e("min")} onChange={(v) => onChange({ ...n, min: v })} />
          <NumField path={`${path}.max`} label={n.kind === "inverse_linear" ? "Worst value (scores 0)" : "Highest value (scores 100)"} value={n.max} unit={unit} error={e("max")} onChange={(v) => onChange({ ...n, max: v })} />
        </div>
      )}
      {n.kind === "enum_map" && (
        <Group path={`${path}.map`} error={e("map")}>
          <MapTable path={path} map={n.map} suggestions={info?.values} errors={errors} onChange={(map) => onChange({ kind: "enum_map", map })} />
        </Group>
      )}
      {n.kind === "step" && (
        <Group path={`${path}.steps`} error={e("steps")}>
          <div className="overflow-x-auto">
            <table className="ledger min-w-[420px]">
              <thead>
                <tr>
                  <th scope="col">From value{unit ? ` (${unit})` : ""}</th>
                  <th scope="col">Score (0 to 100)</th>
                  <th scope="col">
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {n.steps.map((s, i) => (
                  <tr key={i}>
                    <td className="pr-3">
                      <NumField path={`${path}.steps.${i}.gte`} label={<span className="sr-only">From value, step {i + 1}</span>} value={s.gte} unit={unit} error={e(`steps.${i}.gte`)} onChange={(v) => onChange({ ...n, steps: n.steps.map((x, j) => (j === i ? { ...x, gte: v } : x)) })} />
                    </td>
                    <td className="pr-3">
                      <NumField path={`${path}.steps.${i}.score`} label={<span className="sr-only">Score, step {i + 1}</span>} value={s.score} error={e(`steps.${i}.score`)} onChange={(v) => onChange({ ...n, steps: n.steps.map((x, j) => (j === i ? { ...x, score: v } : x)) })} />
                    </td>
                    <td>
                      <button type="button" className="btn btn-line btn-sm" onClick={() => onChange({ ...n, steps: n.steps.filter((_, j) => j !== i) })}>
                        Remove<span className="sr-only"> step {i + 1}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" className="btn btn-line btn-sm mt-2" onClick={() => onChange({ ...n, steps: [...n.steps, { gte: 0, score: 0 }] })}>
            Add step
          </button>
        </Group>
      )}
    </div>
  );
}

/** Value → points table for an enum_map. Names are free text, with the field's own values offered as suggestions. */
function MapTable({ path, map, suggestions, errors, onChange }: { path: string; map: Record<string, number>; suggestions?: readonly string[]; errors: Errors; onChange: (m: Record<string, number>) => void }) {
  const entries = Object.entries(map);
  const listId = `${fieldId(path)}-values`;
  const rename = (from: string, to: string) => {
    if (to !== from && Object.hasOwn(map, to)) return;
    onChange(Object.fromEntries(entries.map(([k, v]) => [k === from ? to : k, v])));
  };
  const add = () => {
    const free = (suggestions ?? []).find((s) => !Object.hasOwn(map, s));
    let name = free ?? "";
    for (let i = 1; name === "" || Object.hasOwn(map, name); i += 1) name = `value_${i}`;
    onChange({ ...map, [name]: 0 });
  };
  return (
    <>
      {suggestions && <datalist id={listId}>{suggestions.map((s) => <option key={s} value={s} />)}</datalist>}
      <div className="overflow-x-auto">
        <table className="ledger min-w-[420px]">
          <thead>
            <tr>
              <th scope="col">Value</th>
              <th scope="col">Score (0 to 100)</th>
              <th scope="col">
                <span className="sr-only">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map(([k, v], i) => (
              <tr key={i}>
                <td className="pr-3">
                  <label htmlFor={fieldId(`${path}.mapkey.${i}`)} className="sr-only">
                    Value name, row {i + 1}
                  </label>
                  <input id={fieldId(`${path}.mapkey.${i}`)} className="field" list={suggestions ? listId : undefined} value={k} autoComplete="off" onChange={(ev) => rename(k, ev.target.value)} />
                </td>
                <td className="pr-3">
                  <NumField path={`${path}.map.${k}`} label={<span className="sr-only">Score for {k || `row ${i + 1}`}</span>} value={v} error={errors[`${path}.map.${k}`]} onChange={(x) => onChange({ ...map, [k]: x })} />
                </td>
                <td>
                  <button type="button" className="btn btn-line btn-sm" onClick={() => onChange(Object.fromEntries(entries.filter(([key]) => key !== k)))}>
                    Remove<span className="sr-only"> {k || `row ${i + 1}`}</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="btn btn-line btn-sm mt-2" onClick={add}>
        Add value
      </button>
    </>
  );
}
