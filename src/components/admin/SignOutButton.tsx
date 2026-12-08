"use client";

import { useState } from "react";
import { apiFetch, ApiClientError } from "@/lib/client/api";
import { notify } from "@/components/shell/Notices";

/** Ends this session and returns to the sign-in page with a full load, so no staff page stays cached. */
export function SignOutButton() {
  const [busy, setBusy] = useState(false);

  const signOut = async () => {
    setBusy(true);
    try {
      await apiFetch("/api/v1/staff/logout", { method: "POST", body: "{}" });
      window.location.assign("/admin/login");
    } catch (e) {
      notify(e instanceof ApiClientError ? e.message : "You could not be signed out. Try again.", "warn");
      setBusy(false);
    }
  };

  return (
    <button type="button" className="btn btn-line btn-sm" onClick={signOut} disabled={busy}>
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}
