"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { apiFetch, ApiClientError } from "@/lib/client/api";
import { ErrorSummary, TextField, type FieldErrors } from "@/components/hallmark/fields";
import { safeNext } from "./safe-next";

export function SignInForm({ next }: { next?: string }) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const missing: FieldErrors = {};
    if (!username.trim()) missing.username = "Enter your username.";
    if (!password) missing.password = "Enter your password.";
    setErrors(missing);
    if (Object.keys(missing).length) return;

    setBusy(true);
    try {
      const { mustChangePassword } = await apiFetch<{ mustChangePassword: boolean }>("/api/v1/staff/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      router.replace(mustChangePassword ? "/admin/password" : safeNext(next));
    } catch (err) {
      setErrors({ _form: err instanceof ApiClientError ? err.message : "Signing in failed. Check your connection and try again." });
      setPassword("");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <ErrorSummary id="sign-in-errors" errors={errors} />
      <TextField id="username" label="Username" value={username} onChange={setUsername} error={errors.username} autoComplete="username" />
      <TextField id="password" label="Password" type="password" value={password} onChange={setPassword} error={errors.password} autoComplete="current-password" />
      <div>
        <button type="submit" className="btn btn-plate" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </div>
    </form>
  );
}
