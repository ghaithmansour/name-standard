import { expect, test, type Page } from "@playwright/test";
import { resetDemo } from "./helpers";

test.beforeEach(async ({ request }) => resetDemo(request));

async function fillBasics(page: Page, quantity: string) {
  await page.goto("/procure");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Procure");
  await page.getByLabel("Title", { exact: true }).fill("Laptop refresh 2027");
  await page.getByLabel("Organisation", { exact: true }).fill("Ministry of Digital Services");
  await page.getByRole("radio", { name: "Government" }).check();
  await page.getByLabel("Quantity", { exact: true }).fill(quantity);
  await page.getByLabel("Budget", { exact: true }).fill("500000");
  await page.getByLabel("Horizon", { exact: true }).fill("4");
}

test("procure finds a best value for 250 laptops within US$500,000 and the PDF downloads", async ({ page }) => {
  await fillBasics(page, "250");
  await page.getByRole("radio", { name: "Silver", exact: true }).check();
  await page.getByRole("checkbox", { name: "AI laptop", exact: true }).check();
  await page.getByRole("checkbox", { name: "AI 2-in-1", exact: true }).check();
  await page.getByRole("button", { name: "Analyse purchase" }).click();

  const best = page.getByRole("region", { name: "Best value" });
  await expect(best).toBeVisible();
  await expect(best).toContainText(/under budget/);
  await expect(page.getByRole("region", { name: "Budget fit" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Excluded devices" })).toContainText("AI workstation is not an allowed form factor");

  const href = await page.getByRole("link", { name: "Download procurement PDF" }).getAttribute("href");
  expect(href).toMatch(/^\/api\/v1\/reports\/procurement\?id=/);
  const pdf = await page.request.get(href!);
  expect(pdf.ok()).toBeTruthy();
  expect(pdf.headers()["content-type"]).toContain("application/pdf");

  await expect(page.getByRole("region", { name: "Recent analyses" })).toContainText("Laptop refresh 2027");
});

test("quantity 0 shows the validation message inline", async ({ page }) => {
  await fillBasics(page, "0");
  await page.getByRole("button", { name: "Analyse purchase" }).click();
  await expect(page.getByText("Quantity must be at least 1.")).toBeVisible();
  await expect(page.getByLabel("Quantity", { exact: true })).toHaveAttribute("aria-invalid", "true");
});

test("requirements from Decide pre-fill the procurement form", async ({ page }) => {
  await page.goto("/procure?orgType=government&quantity=2000&minGrade=silver&categories=ai_laptop,ai_2in1&maxWeightKg=1.5");
  await expect(page.getByRole("radio", { name: "Government" })).toBeChecked();
  await expect(page.getByLabel("Quantity", { exact: true })).toHaveValue("2000");
  await expect(page.getByRole("radio", { name: "Silver", exact: true })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "AI laptop", exact: true })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "AI 2-in-1", exact: true })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "AI workstation", exact: true })).not.toBeChecked();
  await expect(page.getByLabel("Maximum weight")).toHaveValue("1.5");
});
