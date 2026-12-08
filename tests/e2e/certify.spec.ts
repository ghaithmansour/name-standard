import { expect, test } from "@playwright/test";
import { resetDemo, signInAsStaff } from "./helpers";

test.beforeEach(async ({ request }) => resetDemo(request));

test("a certificate issued by staff verifies publicly, and revoking it in the admin shows Revoked", async ({ page }) => {
  await signInAsStaff(page);
  const res = await page.request.post("/api/v1/certificates", { data: { slug: "hp-elitebook-x-g1a-14" } });
  expect(res.ok()).toBeTruthy();
  const code: string = (await res.json()).data.code;

  await page.context().clearCookies();
  await page.goto(`/verify/${code.toLowerCase()}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Valid");
  await expect(page.getByText(code).first()).toBeVisible();
  await expect(page.getByText(/fingerprint was recomputed/i)).toBeVisible();
  await expect(page.getByText(/^Specimen/).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Download the certificate PDF/ })).toHaveAttribute("href", `/api/v1/reports/certificate?code=${code}`);

  await page.goto("/verify/NS-0000-0000-ZZZZ");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("No certificate with this code");

  await signInAsStaff(page);
  await page.goto("/admin/certificates");
  const row = page.getByRole("row").filter({ hasText: code });
  await row.getByRole("button", { name: /Revoke/ }).click();
  const dialog = page.getByRole("dialog", { name: /Revoke certificate/ });
  await dialog.getByLabel("Reason for revoking").fill("Demonstration of revocation");
  await dialog.getByRole("button", { name: "Revoke certificate" }).click();
  await expect(row).toContainText("Revoked");

  await page.goto(`/verify/${code}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Revoked");
});

test("the verify box on the certify page opens the public verification page", async ({ page }) => {
  await page.goto("/certify");
  await page.getByLabel("Certificate code").fill("ns-0000-0000-zzzz");
  await page.getByRole("button", { name: "Verify certificate" }).click();
  await expect(page).toHaveURL(/\/verify\/NS-0000-0000-ZZZZ$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("No certificate with this code");
});

test("the certify page shows the register and no evidence queue or revoke control", async ({ page }) => {
  await page.goto("/certify");
  await expect(page.getByRole("heading", { name: "Certificate register" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Evidence queue" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Revoke/ })).toHaveCount(0);
});
