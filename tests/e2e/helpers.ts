import { request, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

/** Signed-in staff cookies written by global-setup.ts. */
export const STAFF_STATE = ".data/e2e-staff.json";
/** The password global-setup.ts gives the bootstrapped e2e-admin account. */
export const E2E_STAFF_PASSWORD = "e2e-staff-password-1";

const BASE_URL = "http://localhost:3200";

/**
 * Restore the seed state so each spec starts from the same demo data. Signs in with the staff
 * state from global setup. The argument is ignored; it keeps older specs compiling.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the parameter only keeps older call sites compiling
export async function resetDemo(_request?: APIRequestContext) {
  const ctx = await request.newContext({ baseURL: BASE_URL, storageState: STAFF_STATE });
  try {
    const res = await ctx.post("/api/v1/demo/reset", { data: {} });
    if (!res.ok()) throw new Error(`Demo reset failed: ${res.status()} ${await res.text()}`);
  } finally {
    await ctx.dispose();
  }
}

/** Give the page's browser context the signed-in staff session from global setup. */
export async function signInAsStaff(page: Page) {
  const { cookies } = JSON.parse(await readFile(STAFF_STATE, "utf8")) as { cookies: Parameters<BrowserContext["addCookies"]>[0] };
  await page.context().addCookies(cookies);
}

/** An API client carrying the staff session. Dispose it when done. */
export function staffApi(): Promise<APIRequestContext> {
  return request.newContext({ baseURL: BASE_URL, storageState: STAFF_STATE });
}
