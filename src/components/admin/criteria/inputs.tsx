"use client";

import { useState, type ReactNode } from "react";
import { ErrorText, parseNumber, TextField } from "@/components/hallmark/fields";

export type Errors = Record<string, string>;
/** Every input in the editor gets this id, so a listed problem can focus it. */
export const fieldId = (path: string) => `field-${path}`;

/**
 * A number input that keeps what is being typed ("0.", "-") while the definition holds the parsed
 * number. An empty or unreadable entry is held as NaN, which the validator reports.
 */
export function NumField({
  path,
  label,
  value,
  onChange,
  error,
  unit,
  hint,
  disabled,
  className,
}: {
  path: string;
  label: ReactNode;
  value: number;
  onChange: (n: number) => void;
  error?: string;
  unit?: string;
  hint?: ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  const [text, setText] = useState(Number.isFinite(value) ? String(value) : "");
  const [seen, setSeen] = useState(value);
  if (!Object.is(value, seen)) {
    setSeen(value);
    const typed = parseNumber(text);
    if (!Object.is(typed ?? NaN, value)) setText(Number.isFinite(value) ? String(value) : "");
  }
  if (disabled)
    return (
      <div className={className}>
        <label htmlFor={fieldId(path)} className="label">
          {label}
        </label>
        <input id={fieldId(path)} className="field opacity-70" value={text} disabled readOnly />
        {hint && <p className="mt-1.5 mb-0 text-[12.5px] leading-snug text-ink-3">{hint}</p>}
      </div>
    );
  return (
    <TextField
      id={fieldId(path)}
      className={className}
      label={label}
      value={text}
      inputMode="decimal"
      suffix={unit}
      error={error}
      hint={hint}
      onChange={(s) => {
        setText(s);
        const n = parseNumber(s) ?? NaN;
        setSeen(n);
        onChange(n);
      }}
    />
  );
}

export function SelectField({
  path,
  label,
  value,
  onChange,
  options,
  error,
  hint,
  className,
}: {
  path: string;
  label: ReactNode;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  error?: string;
  hint?: ReactNode;
  className?: string;
}) {
  const id = fieldId(path);
  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <select
        id={id}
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

/** A group a listed problem can point to; the first control inside it receives focus. */
export function Group({ path, error, children, className }: { path: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <div id={fieldId(path)} className={className}>
      {children}
      <ErrorText id={`${fieldId(path)}-error`}>{error}</ErrorText>
    </div>
  );
}
