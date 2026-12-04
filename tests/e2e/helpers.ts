import type { APIRequestContext } from "@playwright/test";

/** Restore the seed state so each spec starts from the same demo data. */
export async function resetDemo(request: APIRequestContext, passcode?: string) {
  const res = await request.post("/api/v1/demo/reset", { headers: passcode ? { "x-demo-passcode": passcode } : {} });
  if (!res.ok()) throw new Error(`Demo reset failed: ${res.status()}`);
}
