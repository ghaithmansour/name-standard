import { expect, test } from "@playwright/test";
import { E2E_STAFF_PASSWORD } from "./helpers";

const USERNAME = "e2e-admin";
const SIGN_IN_ERROR = "Username or password is not right, or the account is locked. Try again in 15 minutes or ask a colleague.";

test("visiting /admin signed out lands on the login page", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin$/);
  await expect(page.getByRole("heading", { name: "Sign in to staff admin" })).toBeVisible();
});

test("a wrong password shows the generic error", async ({ page }) => {
  await page.goto("/admin/login");
  await page.getByLabel("Username").fill(USERNAME);
  await page.getByLabel("Password").fill("not-the-right-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: SIGN_IN_ERROR })).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("staff sign in, see their name, and sign out", async ({ page }) => {
  await page.goto("/admin/staff");
  await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin%2Fstaff$/);
  await page.getByLabel("Username").fill(USERNAME);
  await page.getByLabel("Password").fill(E2E_STAFF_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page).toHaveURL(/\/admin\/staff$/);
  await expect(page.getByRole("heading", { name: "Staff", level: 1 })).toBeVisible();
  await expect(page.getByTestId("signed-in-as")).toHaveText(USERNAME);
  await expect(page.getByRole("navigation", { name: "Staff admin" }).getByRole("link", { name: "Activity" })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/admin\/login/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin$/);
});

test("admin pages are not indexed", async ({ page }) => {
  await page.goto("/admin/login");
  await expect(page.getByRole("heading", { name: "Sign in to staff admin" })).toBeVisible();
  // "nofollow" too: a not-found page carries a bare "noindex" of its own.
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex, nofollow/);
});
