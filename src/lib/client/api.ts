"use client";

export class ApiClientError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: { path: string; message: string }[],
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

/** Call /api/v1. Returns `data` on success; throws ApiClientError (after redirecting to sign-in when the session is missing). */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, { ...init, headers: { "content-type": "application/json", ...init.headers } });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const e = body?.error ?? {};
    if (res.status === 401 && e.code === "staff_session_required" && !location.pathname.startsWith("/admin/login")) {
      window.location.assign("/admin/login?next=" + encodeURIComponent(location.pathname + location.search));
    }
    throw new ApiClientError(res.status, e.code ?? "internal", e.message ?? "The request failed. Try again.", e.details);
  }
  return body.data as T;
}
