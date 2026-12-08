import { expect, test } from "@playwright/test";
import { resetDemo } from "./helpers";

test.beforeEach(async ({ request }) => resetDemo(request));

test("overview shows the catalogue, grade distribution, held-back devices and the framework", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("AI device intelligence");
  await expect(page.getByTestId("reading-devices")).toContainText("17");
  await expect(page.getByRole("link", { name: /Platinum: 1 device/ })).toBeVisible();
  const held = page.getByRole("region", { name: "Held below their score band" });
  await expect(held.getByRole("link", { name: /HP EliteBook X G1a/ })).toBeVisible();
  await expect(held).toContainText("Gold range");
  await expect(page.getByText(/NSF v1\.0/).first()).toBeVisible();
  await page.getByRole("link", { name: /Platinum: 1 device/ }).click();
  await expect(page).toHaveURL(/\/devices\?grade=platinum/);
});

test("every step of the demonstration path leads somewhere a visitor can act", async ({ page }) => {
  await page.goto("/");
  const path = page.getByRole("list").filter({ has: page.getByRole("link", { name: /Compare it with three rivals/ }) });
  await expect(path.getByRole("link", { name: /certificate register/ })).toHaveAttribute("href", "/certify");
  await expect(path).not.toContainText("Check the certificate publicly by code or QR.");
  await path.getByRole("link", { name: /certificate register/ }).click();
  await expect(page.getByRole("heading", { name: "Verify by code" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Certificate register" })).toBeVisible();
});
