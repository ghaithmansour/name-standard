import type { InputHTMLAttributes, ReactNode } from "react";
import { formatUsd, GRADE_LABEL } from "@/engine/labels";
import { GRADE_ORDER } from "@/engine/types";
import { GradeMark } from "@/components/hallmark/marks";

/** Form primitives shared by the Decide, Procure, Certify and Verify forms: tray fields, chip choices and inline errors. */

export type FieldErrors = Record<string, string>;

export interface FieldMeta {
  /** Name used in messages, e.g. "Quantity". */
  label: string;
  /** What to say when the value is missing. */
  required?: string;
  /** How to print limits: "usd" → US$1,000; any other string is appended (" GB"). */
  unit?: string;
}

const fmtLimit = (n: string, unit?: string) => {
  const v = Number(n);
  if (unit === "usd" && Number.isFinite(v)) return formatUsd(v);
  return `${Number.isFinite(v) ? v.toLocaleString("en-US") : n}${unit && unit !== "usd" ? unit : ""}`;
};

/**
 * Turn an API validation message into one that says what happened and how to fix it.
 * Messages written for people (e.g. "Quantity must be at least 1.") pass through unchanged;
 * generic schema messages are rewritten with the field's name and the limit the API reported.
 */
export function friendlyMessage(message: string, meta: FieldMeta | undefined): string {
  const label = meta?.label ?? "This value";
  const unit = meta?.unit;
  if (/expected string to have >=1 characters/.test(message)) return meta?.required ?? `Enter ${label.toLowerCase()}.`;
  if (/expected (number|int), received (undefined|null|NaN)/.test(message)) return meta?.required ?? `Enter ${label.toLowerCase()} as a number.`;
  if (/expected number, received string/.test(message)) return `Enter ${label.toLowerCase()} as a number, without letters.`;
  if (/expected int/.test(message)) return `${label} must be a whole number.`;
  let m = /Too small: expected number to be >=(\S+)/.exec(message);
  if (m) return `${label} must be at least ${fmtLimit(m[1], unit)}.`;
  m = /Too small: expected number to be >(\S+)/.exec(message);
  if (m) return `${label} must be more than ${fmtLimit(m[1], unit)}.`;
  m = /Too big: expected number to be <=(\S+)/.exec(message);
  if (m) return `${label} must be at most ${fmtLimit(m[1], unit)}.`;
  m = /Too big: expected string to have <=(\S+) characters/.exec(message);
  if (m) return `${label} can be at most ${m[1]} characters.`;
  return message;
}

/** Map API `details` to field ids. Paths without a field are collected under "_form". */
export function mapDetails(details: { path: string; message: string }[] | undefined, fields: Record<string, FieldMeta>): FieldErrors {
  const out: FieldErrors = {};
  for (const d of details ?? []) {
    const key = d.path in fields ? d.path : "_form";
    const text = friendlyMessage(d.message, fields[d.path]);
    out[key] = out[key] && key === "_form" ? `${out[key]} ${text}` : (out[key] ?? text);
  }
  return out;
}

/** Parse a number typed by a person: ignores thousands separators, spaces and a US$ prefix. Blank → undefined. */
export function parseNumber(raw: string): number | undefined {
  const s = raw.replace(/US\$|\$|,|\s/gi, "");
  if (s === "") return undefined;
  return Number(s);
}

const describedBy = (id: string, hint?: ReactNode, error?: string) => [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;

export function ErrorText({ id, children }: { id: string; children?: string }) {
  if (!children) return null;
  return (
    <p id={id} className="mt-1.5 mb-0 flex gap-1.5 text-[13px] leading-snug text-[#A85F33]">
      <svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true" className="mt-[3px] shrink-0">
        <path d="M3.5 3.5 L10.5 10.5 M10.5 3.5 L3.5 10.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span>{children}</span>
    </p>
  );
}

export function TextField({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  prefix,
  suffix,
  inputMode,
  autoComplete = "off",
  className = "",
  placeholder,
  type = "text",
}: {
  id: string;
  label: ReactNode;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: ReactNode;
  prefix?: string;
  suffix?: string;
  inputMode?: "numeric" | "decimal" | "text";
  autoComplete?: string;
  className?: string;
  placeholder?: string;
  type?: "text" | "password";
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="relative">
        {prefix && (
          <span className="pointer-events-none absolute top-1/2 left-[11px] -translate-y-1/2 text-[13px] text-ink-3" aria-hidden="true">
            {prefix}
          </span>
        )}
        <input
          id={id}
          name={id}
          type={type}
          className="field max-[759px]:text-[16px]"
          style={{ paddingLeft: prefix ? `${11 + prefix.length * 8 + 4}px` : undefined, paddingRight: suffix ? `${11 + suffix.length * 7.5 + 4}px` : undefined }}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          inputMode={inputMode}
          autoComplete={autoComplete}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
        />
        {suffix && (
          <span className="pointer-events-none absolute top-1/2 right-[11px] -translate-y-1/2 text-[13px] text-ink-3" aria-hidden="true">
            {suffix}
          </span>
        )}
      </div>
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 mb-0 text-[12.5px] leading-snug text-ink-3">
          {hint}
        </p>
      )}
      <ErrorText id={`${id}-error`}>{error}</ErrorText>
    </div>
  );
}

export interface ChipOption<T extends string> {
  value: T;
  label: string;
  /** Decoration shown before the label (hidden from assistive technology). */
  mark?: ReactNode;
}

const CHIP =
  "inline-flex min-h-[36px] cursor-pointer items-center gap-2 rounded-[5px] px-3 py-1.5 text-[13.5px] text-ink-2 shadow-[inset_0_0_0_1px_rgba(18,58,51,0.28)] transition-colors hover:text-ink has-checked:bg-velvet/10 has-checked:text-ink has-checked:shadow-[inset_0_0_0_1px_rgba(18,58,51,0.72),inset_0_1px_3px_rgba(18,58,51,0.16)]";

/** Recessed socket; checked fills it with brushed silver. */
function Socket({ type, ...input }: { type: "radio" | "checkbox" } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <span className="relative inline-grid size-[15px] shrink-0 place-items-center">
      <input
        type={type}
        className={`peer m-0 size-[15px] cursor-pointer appearance-none bg-velvet/10 shadow-[inset_0_1px_2px_rgba(18,58,51,0.26),0_1px_0_rgba(255,255,255,0.06)] checked:[background:var(--brush),var(--silv)] checked:shadow-[0_1px_1px_rgba(18,58,51,0.21)] ${type === "radio" ? "rounded-full" : "rounded-[3px]"}`}
        {...input}
      />
      <svg width="15" height="15" viewBox="0 0 15 15" aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-0 peer-checked:opacity-100">
        {type === "radio" ? (
          <circle cx="7.5" cy="7.5" r="2.6" fill="#2a3034" />
        ) : (
          <path d="M3.6 7.8 L6.3 10.4 L11.4 4.6" stroke="#2a3034" strokeWidth="1.9" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        )}
      </svg>
    </span>
  );
}

function ChipGroup({ legend, hint, error, id, children }: { legend: ReactNode; hint?: ReactNode; error?: string; id: string; children: ReactNode }) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0" aria-describedby={describedBy(id, hint, error)} aria-invalid={error ? true : undefined}>
      <legend className="label p-0">{legend}</legend>
      <div className="flex flex-wrap gap-1.5">{children}</div>
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 mb-0 text-[12.5px] leading-snug text-ink-3">
          {hint}
        </p>
      )}
      <ErrorText id={`${id}-error`}>{error}</ErrorText>
    </fieldset>
  );
}

export function RadioChips<T extends string>({
  id,
  legend,
  options,
  value,
  onChange,
  hint,
  error,
}: {
  id: string;
  legend: ReactNode;
  options: ChipOption<T>[];
  value: T;
  onChange: (v: T) => void;
  hint?: ReactNode;
  error?: string;
}) {
  return (
    <ChipGroup id={id} legend={legend} hint={hint} error={error}>
      {options.map((o) => (
        <label key={o.value} className={CHIP}>
          <Socket type="radio" name={id} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
          {o.mark && (
            <span aria-hidden="true" className="-my-1 inline-flex">
              {o.mark}
            </span>
          )}
          {o.label}
        </label>
      ))}
    </ChipGroup>
  );
}

export function CheckChips<T extends string>({
  id,
  legend,
  options,
  value,
  onChange,
  hint,
  error,
}: {
  id: string;
  legend: ReactNode;
  options: ChipOption<T>[];
  value: T[];
  onChange: (v: T[]) => void;
  hint?: ReactNode;
  error?: string;
}) {
  return (
    <ChipGroup id={id} legend={legend} hint={hint} error={error}>
      {options.map((o) => (
        <label key={o.value} className={CHIP}>
          <Socket
            type="checkbox"
            name={id}
            value={o.value}
            checked={value.includes(o.value)}
            onChange={(e) => onChange(e.target.checked ? [...value, o.value] : value.filter((v) => v !== o.value))}
          />
          {o.label}
        </label>
      ))}
    </ChipGroup>
  );
}

export function Toggle({ id, label, checked, onChange, hint, disabled }: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void; hint?: ReactNode; disabled?: boolean }) {
  return (
    <div>
      <label htmlFor={id} className={CHIP}>
        <Socket type="checkbox" id={id} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} aria-describedby={hint ? `${id}-hint` : undefined} />
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 mb-0 text-[12.5px] leading-snug text-ink-3">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Lists problems that do not belong to one field, and points to the highlighted ones. */
export function ErrorSummary({ errors, id }: { errors: FieldErrors; id: string }) {
  const fieldCount = Object.keys(errors).filter((k) => k !== "_form").length;
  if (!fieldCount && !errors._form) return null;
  return (
    <div id={id} role="alert" tabIndex={-1} className="rounded-[6px] bg-[#fbf1ea] px-4 py-3 text-[13.5px] text-[#6e3816] shadow-[inset_0_0_0_1px_#A85F33]">
      {errors._form && <p className="m-0">{errors._form}</p>}
      {fieldCount > 0 && (
        <p className="m-0">
          {fieldCount === 1 ? "One field needs attention" : `${fieldCount} fields need attention`}. The message under each highlighted field says how to fix it.
        </p>
      )}
    </div>
  );
}

/** Minimum-grade choices, lowest to highest; the lowest grade is the same as "any grade", so it is offered as that. */
export const MIN_GRADE_OPTIONS = [
  { value: "" as const, label: "Any grade" },
  ...GRADE_ORDER.slice(0, -1)
    .reverse()
    .map((g) => ({ value: g, label: GRADE_LABEL[g], mark: <GradeMark grade={g} size="sm" /> })),
];
