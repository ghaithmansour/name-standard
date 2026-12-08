import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { request, type FullConfig } from "@playwright/test";
import { E2E_STAFF_PASSWORD, STAFF_STATE } from "./helpers";

// Match ADMIN_USERNAME and ADMIN_INITIAL_PASSWORD in playwright.config.ts.
const USERNAME = "e2e-admin";
const INITIAL_PASSWORD = "e2e-initial-password";

/**
 * Sign the bootstrap account in once and save its session for the specs. On a fresh server the
 * first sign-in creates the account with the initial password, which is then changed.
 */
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0].use.baseURL;
  const ctx = await request.newContext({ baseURL });
  try {
    const signIn = (password: string) => ctx.post("/api/v1/staff/login", { data: { username: USERNAME, password } });
    const res = await signIn(E2E_STAFF_PASSWORD);
    if (res.status() === 401) {
      const first = await signIn(INITIAL_PASSWORD);
      if (!first.ok()) throw new Error(`Staff bootstrap sign-in failed: ${first.status()} ${await first.text()}`);
      const change = await ctx.post("/api/v1/staff/password", { data: { current: INITIAL_PASSWORD, next: E2E_STAFF_PASSWORD } });
      if (!change.ok()) throw new Error(`Staff password change failed: ${change.status()} ${await change.text()}`);
    } else if (!res.ok()) {
      throw new Error(`Staff sign-in failed: ${res.status()} ${await res.text()}`);
    }
    await mkdir(dirname(STAFF_STATE), { recursive: true });
    await ctx.storageState({ path: STAFF_STATE });
  } finally {
    await ctx.dispose();
  }
}
