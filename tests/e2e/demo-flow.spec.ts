import { expect, test } from "@playwright/test";
import { resetDemo, signInAsStaff } from "./helpers";

test.beforeEach(async ({ request }) => resetDemo(request));

/** The five-minute investor demo, end to end, exactly as a presenter clicks through it. */
test("demo flow: held back → verified → certified → verified publicly → compared → recommended → procured", async ({ page }) => {
  // Overview: the held-back device is called out.
  await page.goto("/");
  const held = page.getByRole("region", { name: "Held below their score band" });
  await held.getByRole("link", { name: /HP EliteBook X G1a/ }).click();

  // Evaluation: 84.2 in the Gold range, awarded Silver.
  await expect(page).toHaveURL(/\/devices\/hp-elitebook-x-g1a-14/);
  const hallmark = page.getByRole("region", { name: /^Hallmark/ });
  await expect(page.getByRole("region", { name: /^Assay reading/ })).toContainText("84.2");
  await expect(hallmark.getByTestId("awarded-grade")).toHaveText("Silver");

  // Staff verify the pending benchmark in the admin: re-graded to Gold.
  await signInAsStaff(page);
  await page.goto("/admin/devices/hp-elitebook-x-g1a-14");
  const adminHallmark = page.getByRole("region", { name: /^Hallmark/ });
  const benchmark = page.getByRole("list", { name: "Evidence" }).getByRole("listitem").filter({ hasText: "Independent NPU benchmark report" });
  await benchmark.getByRole("button", { name: "Verify by lab" }).click();
  await expect(adminHallmark.getByTestId("awarded-grade")).toHaveText("Gold");

  // Staff issue the certificate; the public checks it by code, signed out.
  await adminHallmark.getByRole("button", { name: "Issue certificate" }).click();
  const code = (await adminHallmark.getByTestId("certificate-code").textContent())!.trim();
  expect(code).toMatch(/^NS-\d{4}-\d{4}-[0-9A-F]{4}$/);
  await page.context().clearCookies();
  await page.goto(`/verify/${code}`);
  await expect(page).toHaveURL(new RegExp(`/verify/${code}`));
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Valid certificate");
  const pdf = await page.request.get(`/api/v1/reports/certificate?code=${code}`);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");

  // Compare it with three rivals.
  await page.goto("/compare?d=hp-elitebook-x-g1a-14,lenovo-thinkpad-p14s-gen6-amd,apple-macbook-pro-14-m4-pro,dell-latitude-7455");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Compare");
  await expect(page.getByRole("link", { name: "Lenovo ThinkPad P14s Gen 6 AMD" })).toBeVisible();

  // A government recommendation, then procurement from it.
  await page.goto("/decide");
  await page.getByRole("radio", { name: "Government" }).check();
  await page.getByRole("checkbox", { name: "Secure operations" }).check();
  await page.getByRole("checkbox", { name: "AI laptop", exact: true }).check();
  await page.getByRole("radio", { name: "Silver", exact: true }).check();
  await page.getByRole("button", { name: "Rank devices" }).click();
  await expect(page.getByRole("region", { name: "Shortlist" })).toBeVisible();
  await page.getByRole("link", { name: "Start procurement" }).click();
  await expect(page).toHaveURL(/\/procure/);
  await page.getByLabel("Title", { exact: true }).fill("Ministry laptop refresh");
  await page.getByLabel("Organisation", { exact: true }).fill("Demo ministry");
  await page.getByLabel("Quantity", { exact: true }).fill("250");
  await page.getByLabel("Budget", { exact: true }).fill("500000");
  await page.getByLabel("Horizon", { exact: true }).fill("4");
  await page.getByRole("button", { name: "Analyse purchase" }).click();
  await expect(page.getByRole("region", { name: "Best value" })).toBeVisible();
  const href = await page.getByRole("link", { name: "Download procurement PDF" }).getAttribute("href");
  const report = await page.request.get(href!);
  expect(report.headers()["content-type"]).toBe("application/pdf");
});
