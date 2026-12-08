"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { apiFetch, ApiClientError } from "@/lib/client/api";
import { ErrorSummary, TextField, type FieldErrors } from "@/components/hallmark/fields";
import { notify } from "@/components/shell/Notices";
import { PASSWORD_MIN } from "@/server/auth/policy";

/** Which field a server message belongs to. */
const fieldFor = (message: string) => (/current password/i.test(message) ? "current" : /characters|password you/i.test(message) ? "next" : "_form");

export function PasswordForm() {
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found: FieldErrors = {};
    if (!current) found.current = "Enter your current password.";
    if (!next) found.next = "Enter a new password.";
    if (next && confirm !== next) found.confirm = "The two new passwords don't match.";
    setErrors(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    try {
      await apiFetch("/api/v1/staff/password", { method: "POST", body: JSON.stringify({ current, next }) });
      notify("Your password is changed. Any other sessions were signed out.");
      router.replace("/admin");
      router.refresh();
    } catch (err) {
      const message = err instanceof ApiClientError ? err.message : "Your password could not be changed. Try again.";
      setErrors({ [err instanceof ApiClientError && err.code === "invalid_request" ? fieldFor(message) : "_form"]: message });
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="grid max-w-[420px] gap-4">
      <ErrorSummary id="password-errors" errors={errors} />
      <TextField id="current" label="Current password" type="password" value={current} onChange={setCurrent} error={errors.current} autoComplete="current-password" />
      <TextField id="next" label="New password" type="password" value={next} onChange={setNext} error={errors.next} hint={`At least ${PASSWORD_MIN} characters.`} autoComplete="new-password" />
      <TextField id="confirm" label="Confirm new password" type="password" value={confirm} onChange={setConfirm} error={errors.confirm} autoComplete="new-password" />
      <div>
        <button type="submit" className="btn btn-plate" disabled={busy}>
          {busy ? "Changing…" : "Change password"}
        </button>
      </div>
    </form>
  );
}
