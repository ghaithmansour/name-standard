"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { apiFetch, ApiClientError } from "@/lib/client/api";
import { fmtDateTime } from "@/lib/format";
import { ErrorSummary, ErrorText, mapDetails, TextField, type FieldErrors } from "@/components/hallmark/fields";
import { SectionTitle, Well } from "@/components/hallmark/ui";
import { notify } from "@/components/shell/Notices";
import { PASSWORD_MIN } from "@/server/auth/policy";
import type { listStaff } from "@/server/auth/staff";
import { ConfirmDialog } from "./ConfirmDialog";

export type StaffRow = Awaited<ReturnType<typeof listStaff>>[number];

type Pending = { kind: "reset" | "disable" | "enable"; row: StaffRow };

const FIELDS = {
  username: { label: "Username", required: "Enter a username." },
  displayName: { label: "Display name", required: "Enter the name colleagues will see." },
  temporaryPassword: { label: "Temporary password", required: "Enter a temporary password." },
};

const statusOf = (r: StaffRow) => (r.disabled ? "Disabled" : r.mustChangePassword ? "Temporary password" : "Active");
const lastSeen = (r: StaffRow) => (r.lastLoginAt ? fmtDateTime(r.lastLoginAt, { year: true }) : "Never");

/** Which add-form field a server message belongs to. */
const fieldFor = (message: string) =>
  /username/i.test(message) ? "username" : /display name/i.test(message) ? "displayName" : /characters\.$/.test(message) ? "temporaryPassword" : "_form";

/** Staff accounts with per-row actions, and the form to add one. */
export function StaffManager({ staff, meId }: { staff: StaffRow[]; meId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState<Pending | null>(null);
  const [tempPassword, setTempPassword] = useState("");
  const [dialogError, setDialogError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const open = (kind: Pending["kind"], row: StaffRow) => {
    setTempPassword("");
    setDialogError(undefined);
    setPending({ kind, row });
  };

  const confirm = async () => {
    if (!pending) return;
    const { kind, row } = pending;
    if (kind === "reset" && tempPassword.length < PASSWORD_MIN) {
      setDialogError(`Use at least ${PASSWORD_MIN} characters.`);
      return;
    }
    setBusy(true);
    try {
      if (kind === "reset") {
        await apiFetch(`/api/v1/staff/users/${row.id}/reset-password`, { method: "POST", body: JSON.stringify({ temporaryPassword: tempPassword }) });
        notify(`${row.displayName}'s password is reset. They are signed out and choose a new one when they next sign in.`);
      } else {
        await apiFetch(`/api/v1/staff/users/${row.id}/disable`, { method: "POST", body: JSON.stringify({ disabled: kind === "disable" }) });
        notify(kind === "disable" ? `${row.displayName} is disabled and signed out.` : `${row.displayName} can sign in again.`);
      }
      setPending(null);
      router.refresh();
    } catch (e) {
      setDialogError(e instanceof ApiClientError ? e.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const actions = (r: StaffRow) =>
    r.id === meId ? (
      <Link href="/admin/password" className="text-[13px] text-ink">
        Change your password
      </Link>
    ) : (
      <span className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-line btn-sm" onClick={() => open("reset", r)}>
          Reset password
        </button>
        <button type="button" className="btn btn-line btn-sm" onClick={() => open(r.disabled ? "enable" : "disable", r)}>
          {r.disabled ? "Re-enable" : "Disable"}
        </button>
      </span>
    );

  const name = (r: StaffRow) => (
    <>
      {r.displayName}
      {r.id === meId && <span className="ml-2 rounded-[3px] px-1.5 py-0.5 text-[12px] text-ink-3 shadow-[inset_0_0_0_1px_rgba(18,58,51,0.3)]">You</span>}
    </>
  );

  const dialog = pending && {
    reset: {
      title: `Reset ${pending.row.displayName}'s password?`,
      body: (
        <>
          <p>They are signed out at once and must choose their own password after signing in with the temporary one. Share it with them directly.</p>
          <TextField id="reset-temporary-password" label="Temporary password" value={tempPassword} onChange={setTempPassword} error={dialogError} hint={`At least ${PASSWORD_MIN} characters.`} />
        </>
      ),
      confirmLabel: "Reset password",
    },
    disable: {
      title: `Disable ${pending.row.displayName}?`,
      body: <p>{"They are signed out at once and can't sign in until someone re-enables the account."}</p>,
      confirmLabel: "Disable account",
    },
    enable: {
      title: `Re-enable ${pending.row.displayName}?`,
      body: <p>They can sign in again with their current password.</p>,
      confirmLabel: "Re-enable account",
    },
  }[pending.kind];

  return (
    <>
      <Well aria-labelledby="accounts-title">
        <SectionTitle note={`${staff.length} account${staff.length === 1 ? "" : "s"}`}>
          <span id="accounts-title">Accounts</span>
        </SectionTitle>
        <ul className="m-0 list-none p-0 min-[760px]:hidden">
          {staff.map((r) => (
            <li key={r.id} className="grid gap-1 border-t border-pewter py-3 first:border-t-0 first:pt-0">
              <span className="text-[15px] text-ink">{name(r)}</span>
              <span className="text-[12.5px] text-ink-3">
                <span className="mono">{r.username}</span> · {statusOf(r)} · {r.lastLoginAt ? `last signed in ${lastSeen(r)}` : "never signed in"}
              </span>
              <span className="mt-1">{actions(r)}</span>
            </li>
          ))}
        </ul>
        <div className="-mx-1 overflow-x-auto px-1 max-[759px]:hidden">
          <table className="ledger min-w-[680px]">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Username</th>
                <th scope="col">Status</th>
                <th scope="col">Last signed in</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {staff.map((r) => (
                <tr key={r.id}>
                  <td>{name(r)}</td>
                  <td className="mono text-[13px]">{r.username}</td>
                  <td className={r.disabled ? "text-ink-3" : undefined}>{statusOf(r)}</td>
                  <td className="whitespace-nowrap">{lastSeen(r)}</td>
                  <td className="text-right">{actions(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Well>

      <AddStaffForm />

      {dialog && (
        <ConfirmDialog
          open
          title={dialog.title}
          body={
            <>
              {dialog.body}
              {pending?.kind !== "reset" && <ErrorText id="staff-dialog-error">{dialogError}</ErrorText>}
            </>
          }
          confirmLabel={dialog.confirmLabel}
          busy={busy}
          onConfirm={confirm}
          onCancel={() => setPending(null)}
        />
      )}
    </>
  );
}

function AddStaffForm() {
  const router = useRouter();
  const [values, setValues] = useState({ username: "", displayName: "", temporaryPassword: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof values) => (v: string) => setValues((x) => ({ ...x, [key]: v }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found: FieldErrors = {};
    for (const key of Object.keys(FIELDS) as (keyof typeof FIELDS)[]) if (!values[key].trim()) found[key] = FIELDS[key].required;
    if (!found.temporaryPassword && values.temporaryPassword.length < PASSWORD_MIN) found.temporaryPassword = `Use at least ${PASSWORD_MIN} characters.`;
    setErrors(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    try {
      await apiFetch("/api/v1/staff/users", { method: "POST", body: JSON.stringify(values) });
      notify(`${values.displayName.trim()} can now sign in with the temporary password, then choose their own.`);
      setValues({ username: "", displayName: "", temporaryPassword: "" });
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError && err.details?.length) setErrors(mapDetails(err.details, FIELDS));
      else if (err instanceof ApiClientError && err.code === "invalid_request") setErrors({ [fieldFor(err.message)]: err.message });
      else setErrors({ _form: err instanceof ApiClientError ? err.message : "The account could not be added. Try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Well aria-labelledby="add-title">
      <SectionTitle>
        <span id="add-title">Add a staff member</span>
      </SectionTitle>
      <form onSubmit={submit} noValidate className="grid max-w-[720px] gap-4">
        <ErrorSummary id="add-staff-errors" errors={errors} />
        <div className="grid gap-4 min-[760px]:grid-cols-2">
          <TextField id="displayName" label="Display name" value={values.displayName} onChange={set("displayName")} error={errors.displayName} hint="Shown in the admin and the activity log." />
          <TextField id="username" label="Username" value={values.username} onChange={set("username")} error={errors.username} hint="3–40 characters: letters, digits, dot, dash or underscore." />
        </div>
        <TextField
          id="temporaryPassword"
          label="Temporary password"
          value={values.temporaryPassword}
          onChange={set("temporaryPassword")}
          error={errors.temporaryPassword}
          hint={`At least ${PASSWORD_MIN} characters. Share it with them directly; they choose their own when they first sign in.`}
          className="min-[760px]:max-w-[calc(50%-8px)]"
        />
        <div>
          <button type="submit" className="btn btn-plate" disabled={busy}>
            {busy ? "Adding…" : "Add staff member"}
          </button>
        </div>
      </form>
    </Well>
  );
}
