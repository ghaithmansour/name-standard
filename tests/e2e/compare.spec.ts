import { expect, test } from "@playwright/test";
import { resetDemo } from "./helpers";

const FOUR = ["hp-elitebook-x-g1a-14", "lenovo-thinkpad-p14s-gen6-amd", "apple-macbook-pro-14-m4-pro", "dell-latitude-7455"];

test.beforeEach(async ({ request }) => resetDemo(request));

test("compares four devices with the best total score marked", async ({ page }) => {
  await page.goto(`/compare?d=${FOUR.join(",")}`);
  const table = page.getByRole("table", { name: "Device comparison" });
  await expect(table.getByTestId("compare-device")).toHaveCount(4);

  const total = table.getByRole("row").filter({ has: page.getByRole("rowheader", { name: "Total score" }) });
  const best = total.locator('[data-best="true"]');
  await expect(best).toHaveCount(1);
  await expect(best).toHaveAttribute("data-device", "lenovo-thinkpad-p14s-gen6-amd");
  await expect(best).toContainText("87.5");

  // Deltas are shown against the baseline (the first device by default).
  await expect(total.locator('[data-device="lenovo-thinkpad-p14s-gen6-amd"]')).toContainText("+3.3");

  // Grades come from sample criteria, and the page says so.
  await expect(page.getByText("Sample criteria", { exact: true })).toBeVisible();

  // Changing the baseline recomputes the deltas.
  await page.getByLabel("Baseline").selectOption("dell-latitude-7455");
  await expect(page).toHaveURL(/base=dell-latitude-7455/);
  await expect(total.locator('[data-device="lenovo-thinkpad-p14s-gen6-amd"]')).toContainText("+9.1");

  // Differences-only hides rows where every device has the same value.
  const rowsBefore = await table.locator("tbody tr[data-row]").count();
  await page.getByRole("button", { name: "Show differences only" }).click();
  await expect(page.getByRole("button", { name: "Show differences only" })).toHaveAttribute("aria-pressed", "true");
  expect(await table.locator("tbody tr[data-row]:visible").count()).toBeLessThanOrEqual(rowsBefore);

  // Removing a device drops its column.
  await page.getByRole("button", { name: "Remove Apple MacBook Pro 14-inch (M4 Pro, 2024) from the comparison" }).click();
  await expect(table.getByTestId("compare-device")).toHaveCount(3);
  await expect(page).not.toHaveURL(/apple-macbook-pro-14-m4-pro/);
});

test("the comparison PDF link returns a PDF", async ({ page }) => {
  await page.goto(`/compare?d=${FOUR.join(",")}`);
  const href = await page.getByRole("link", { name: "Download comparison PDF" }).getAttribute("href");
  expect(href).toContain("/api/v1/reports/comparison?slugs=");
  const res = await page.request.get(href!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("application/pdf");
});

test("with an empty tray the compare page explains how to add devices", async ({ page }) => {
  await page.goto("/compare");
  await expect(page.getByRole("heading", { name: "Choose devices to compare" })).toBeVisible();
  await expect(page.getByText(/Add to comparison/).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Browse the device catalogue" })).toBeVisible();
});

test("devices in the tray open as a comparison", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ns.compareTray", JSON.stringify(["dell-latitude-7455", "lenovo-thinkpad-p14s-gen6-amd"])));
  await page.goto("/compare");
  await expect(page).toHaveURL(/d=dell-latitude-7455,lenovo-thinkpad-p14s-gen6-amd/);
  await expect(page.getByRole("table", { name: "Device comparison" }).getByTestId("compare-device")).toHaveCount(2);
});

test("an unknown device in the link is reported, not an error page", async ({ page }) => {
  await page.goto("/compare?d=dell-latitude-7455,no-such-device,lenovo-thinkpad-p14s-gen6-amd");
  await expect(page.getByRole("status").filter({ hasText: "no-such-device" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Device comparison" }).getByTestId("compare-device")).toHaveCount(2);
});
