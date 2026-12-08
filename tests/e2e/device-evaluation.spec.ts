import { expect, test, type Page } from "@playwright/test";
import { resetDemo, signInAsStaff } from "./helpers";

test.beforeEach(async ({ request }) => resetDemo(request));

const reading = (page: Page) => page.getByRole("region", { name: /^Assay reading/ });
const hallmark = (page: Page) => page.getByRole("region", { name: /^Hallmark/ });
const evidence = (page: Page) => page.getByRole("list", { name: "Evidence" });

test("a held-back device is verified up to Gold, then certified and publicly valid", async ({ page, request }) => {
  await page.goto("/devices/hp-elitebook-x-g1a-14");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("HP EliteBook X G1a");

  await expect(reading(page)).toContainText("84.2");
  await expect(reading(page)).toContainText("Gold range");
  await expect(hallmark(page).getByTestId("awarded-grade")).toHaveText("Silver");
  const failing = hallmark(page).getByRole("listitem").filter({ hasText: "Evidence verified by manufacturer or lab" });
  await expect(failing).toHaveAttribute("data-passed", "false");
  await expect(hallmark(page)).toContainText("To reach Gold, verify the Independent NPU benchmark report");

  // Staff verify the benchmark and issue the certificate in the admin.
  await signInAsStaff(page);
  await page.goto("/admin/devices/hp-elitebook-x-g1a-14");
  const adminBenchmark = evidence(page).getByRole("listitem").filter({ hasText: "Independent NPU benchmark report" });
  await adminBenchmark.getByRole("button", { name: "Verify by lab" }).click();
  await expect(hallmark(page).getByTestId("awarded-grade")).toHaveText("Gold");
  await expect(page.getByText("Re-graded Silver → Gold")).toBeVisible();
  await expect(adminBenchmark).toContainText("Verified by lab");
  await hallmark(page).getByRole("button", { name: "Issue certificate" }).click();
  const staffCode = hallmark(page).getByTestId("certificate-code");
  await expect(staffCode).toHaveText(/^NS-\d{4}-\d{4}-[0-9A-F]{4}$/);
  const value = (await staffCode.textContent())!.trim();

  // The public page shows the result, signed out.
  await page.context().clearCookies();
  await page.goto("/devices/hp-elitebook-x-g1a-14");
  const benchmark = evidence(page).getByRole("listitem").filter({ hasText: "Independent NPU benchmark report" });
  await expect(benchmark).toContainText("Verified by lab");
  await expect(hallmark(page).getByTestId("awarded-grade")).toHaveText("Gold");
  await expect(hallmark(page).getByTestId("certificate-code")).toHaveText(value);
  await expect(hallmark(page).getByRole("link", { name: /Check it publicly/ })).toHaveAttribute("href", `/verify/${value}`);

  const res = await request.get(`/api/v1/certificates/${value}/verify`);
  expect(res.ok()).toBe(true);
  expect((await res.json()).data.state).toBe("valid");
});

test("the criteria trace shows raw values, weights and scores", async ({ page }) => {
  await page.goto("/devices/hp-elitebook-x-g1a-14");
  const trace = reading(page).getByRole("group").filter({ hasText: "AI capability" });
  await trace.locator("summary").click();
  await expect(trace).toContainText("NPU throughput");
  await expect(trace).toContainText("55 TOPS");
});

test("a Basic device cannot be certified and says why", async ({ page }) => {
  await page.goto("/devices/apple-mac-mini-m4");
  await expect(hallmark(page).getByTestId("awarded-grade")).toHaveText("Basic");
  await expect(hallmark(page).getByRole("button", { name: "Issue certificate" })).toHaveCount(0);
  await expect(hallmark(page)).toContainText("Basic is an assessment only; a certificate needs at least Standard.");
});

test("an unknown device shows a not-found message", async ({ page }) => {
  await page.goto("/devices/nope");
  await expect(page.getByRole("heading", { name: "This device is not in the catalogue" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Browse all devices" })).toBeVisible();
});
