import { expect, test } from "@playwright/test";
import { resetDemo, signInAsStaff } from "./helpers";

const SLUG = "hp-elitebook-x-g1a-14";

test.beforeEach(async ({ page }) => {
  await resetDemo();
  await signInAsStaff(page);
});

test("verifying evidence in the admin queue re-grades the device", async ({ page }) => {
  await page.goto("/admin/certificates");
  const queue = page.getByRole("region", { name: "Evidence queue" });
  const item = queue.getByRole("listitem").filter({ hasText: "HP EliteBook X G1a" });
  await item.getByRole("button", { name: "Verify by lab" }).click();
  await expect(page.getByText(/Silver → Gold/)).toBeVisible();
  await expect(queue.getByRole("listitem").filter({ hasText: "HP EliteBook X G1a" })).toHaveCount(0);

  await page.goto(`/admin/devices/${SLUG}`);
  await expect(page.getByRole("heading", { name: "HP EliteBook X G1a", level: 1 })).toBeVisible();
  await expect(page.getByRole("img", { name: /Gold/ }).first()).toBeVisible();
});

test("staff issue and revoke a certificate", async ({ page }) => {
  await page.goto("/admin/certificates");
  await page.getByRole("region", { name: "Evidence queue" }).getByRole("listitem").filter({ hasText: "HP EliteBook X G1a" }).getByRole("button", { name: "Verify by lab" }).click();
  await expect(page.getByText(/Silver → Gold/)).toBeVisible();

  await page.goto(`/admin/devices/${SLUG}`);
  const hallmark = page.getByRole("region", { name: /Hallmark/ });
  await hallmark.getByRole("button", { name: "Issue certificate" }).click();
  const code = hallmark.getByTestId("certificate-code");
  await expect(code).toHaveText(/^NS-/);
  const text = (await code.textContent())!;

  await page.goto("/admin/certificates");
  const row = page.getByRole("row").filter({ hasText: text });
  await row.getByRole("button", { name: /Revoke/ }).click();
  const dialog = page.getByRole("dialog", { name: /Revoke certificate/ });
  await dialog.getByLabel("Reason for revoking").fill("Demonstration of revocation");
  await dialog.getByRole("button", { name: "Revoke certificate" }).click();
  await expect(row).toContainText("Revoked");
});

test("the public device page no longer offers Issue or Re-run", async ({ page }) => {
  await page.goto(`/devices/${SLUG}`);
  await expect(page.getByRole("heading", { name: "HP EliteBook X G1a", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Issue certificate" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Re-run evaluation" })).toHaveCount(0);
});

test("staff add evidence to a device", async ({ page }) => {
  await page.goto(`/admin/devices/${SLUG}`);
  const form = page.getByRole("form", { name: "Add evidence" });
  await form.getByLabel("Type", { exact: true }).selectOption("security_attestation");
  await form.getByLabel("Title", { exact: true }).fill("Second attestation");
  await form.getByLabel("Issuer", { exact: true }).fill("Example Lab");
  await form.getByLabel("URL", { exact: true }).fill("https://example.com/attestation");
  await form.getByLabel("SHA-256", { exact: true }).fill("a".repeat(64));
  await form.getByLabel("Notes", { exact: true }).fill("Added in a test");
  await form.getByRole("button", { name: "Add evidence" }).click();
  await expect(page.getByText("Evidence added.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Evidence" }).getByText("Second attestation")).toBeVisible();
});

test("staff archive and restore a device", async ({ page }) => {
  await page.goto(`/admin/devices/${SLUG}`);
  await page.getByRole("button", { name: "Archive" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Archive device" }).click();
  await expect(page.getByText("Archived", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Restore" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Restore device" }).click();
  await expect(page.getByText("Archived", { exact: true })).toHaveCount(0);
});
