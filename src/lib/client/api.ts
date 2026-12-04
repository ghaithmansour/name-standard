"use client";

const PASSCODE_KEY = "ns.demoPasscode";
export const PASSCODE_EVENT = "ns:passcode-required";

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

export interface PasscodeRequest {
  wrong: boolean;
  resolve: (passcode: string | null) => void;
}

/** Ask the PasscodeDialog (mounted in the root layout) for the demo passcode. */
function requestPasscode(wrong: boolean): Promise<string | null> {
  return new Promise((resolve) => {
    window.dispatchEvent(new CustomEvent<PasscodeRequest>(PASSCODE_EVENT, { detail: { wrong, resolve } }));
  });
}

async function send(path: string, init: RequestInit): Promise<Response> {
  const passcode = sessionStorage.getItem(PASSCODE_KEY);
  return fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...(passcode ? { "x-demo-passcode": passcode } : {}), ...init.headers },
  });
}

/**
 * Call /api/v1. Returns `data` on success. When the server asks for the demo passcode,
 * prompts for it and retries (up to two attempts); otherwise throws ApiClientError.
 */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res = await send(path, init);
  for (let attempt = 0; res.status === 401 && attempt < 2; attempt++) {
    const passcode = await requestPasscode(attempt > 0 || sessionStorage.getItem(PASSCODE_KEY) !== null);
    if (passcode === null) throw new ApiClientError(401, "passcode_required", "The action was cancelled: it needs the demo passcode.");
    sessionStorage.setItem(PASSCODE_KEY, passcode);
    res = await send(path, init);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const e = body?.error ?? {};
    throw new ApiClientError(res.status, e.code ?? "internal", e.message ?? "The request failed. Try again.", e.details);
  }
  return body.data as T;
}
