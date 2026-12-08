import { expect, test, type Page } from "@playwright/test";
import { resetDemo, signInAsStaff } from "./helpers";

const SLUG = "hp-elitebook-x-g1a-14";

test.beforeEach(async ({ page }) => {
  await resetDemo();
  await signInAsStaff(page);
});

async function fillNewDevice(page: Page, name: string) {
  const form = page.getByRole("form", { name: "New device" });
  await form.getByLabel("Maker", { exact: true }).selectOption({ label: "Add a maker…" });
  await form.getByLabel("Maker name", { exact: true }).fill("Zed Computing");
  await form.getByLabel("Name", { exact: true }).fill(name);
  await form.getByLabel("Model", { exact: true }).fill("ZC-1");
  await form.getByLabel("Release year", { exact: true }).fill("2025");
  await form.getByLabel("Operating system", { exact: true }).fill("Windows 11 Pro");
  await form.getByRole("textbox", { name: "Price", exact: true }).fill("1800");
  await form.getByLabel("Price month", { exact: true }).fill("2025-06");
  await form.getByLabel("Processor (SoC)", { exact: true }).fill("Zed Core 9");
  await form.getByLabel("NPU throughput", { exact: true }).fill("45");
  await form.getByLabel("Memory capacity", { exact: true }).fill("32");
  await form.getByLabel("Secure boot", { exact: true }).selectOption({ label: "Yes" });
  await form.getByLabel("Source URL 1", { exact: true }).fill("https://example.com/zed-core-spec");
  return form;
}

test("staff add a device and it appears in the public catalogue with a grade", async ({ page }) => {
  await page.goto("/admin/devices");
  await page.getByRole("link", { name: "New device" }).click();
  const form = await fillNewDevice(page, "Zed Pro 14");
  await expect(form.getByLabel("Slug", { exact: true })).toHaveValue("zed-pro-14");
  await form.getByRole("button", { name: "Add device" }).click();

  await expect(page).toHaveURL(/\/admin\/devices\/zed-pro-14$/);
  await expect(page.getByRole("heading", { name: "Zed Pro 14", level: 1 })).toBeVisible();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();

  const api = await page.request.get("/api/v1/devices/zed-pro-14");
  expect((await api.json()).data.awardedGrade).not.toBeNull();
  await page.goto("/devices?q=Zed");
  await expect(page.getByRole("link", { name: /Zed Pro 14/ }).first()).toBeVisible();
});

test("a missing field is reported next to it", async ({ page }) => {
  await page.goto("/admin/devices/new");
  const form = page.getByRole("form", { name: "New device" });
  await form.getByLabel("Maker", { exact: true }).selectOption({ label: "Add a maker…" });
  await form.getByLabel("Maker name", { exact: true }).fill("Zed Computing");
  await form.getByLabel("Name", { exact: true }).fill("Zed Bare");
  await form.getByRole("button", { name: "Add device" }).click();
  await expect(form.getByRole("alert")).toContainText("need attention");
  await expect(form.getByLabel("Source URL 1", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await expect(page).toHaveURL(/\/admin\/devices\/new$/);
});

test("editing NPU TOPS warns it affects scoring and re-scores", async ({ page }) => {
  await page.goto(`/admin/devices/${SLUG}/edit`);
  const form = page.getByRole("form", { name: "Edit device" });
  await expect(form.getByText("This change doesn't affect scoring.")).toBeVisible();
  await form.getByLabel("NPU throughput", { exact: true }).fill("10");
  await expect(form.getByText("This change affects scoring: NPU throughput. The device will be re-scored.")).toBeVisible();
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/devices/${SLUG}$`));
  await expect(page.getByText(/Saved\. Re-scored \d+\.\d → \d+\.\d \(\w+\)\./)).toBeVisible();
});

test("editing text that is not scored saves without re-scoring", async ({ page }) => {
  await page.goto(`/admin/devices/${SLUG}/edit`);
  const form = page.getByRole("form", { name: "Edit device" });
  await form.getByLabel("Price note", { exact: true }).fill("Checked again in the demo.");
  await expect(form.getByText("This change doesn't affect scoring.")).toBeVisible();
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
});

test("archiving removes a device from /devices; restoring brings it back", async ({ page }) => {
  await page.goto(`/admin/devices/${SLUG}`);
  await page.getByRole("button", { name: "Archive" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Archive device" }).click();
  await expect(page.getByText("Archived").first()).toBeVisible();

  await page.goto("/devices");
  await expect(page.getByRole("link", { name: /HP EliteBook X G1a/ })).toHaveCount(0);

  await page.goto("/admin/devices");
  await expect(page.getByRole("link", { name: "HP EliteBook X G1a 14" })).toHaveCount(0);
  await page.getByLabel("Show archived").check();
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/archived=1/);
  const row = page.getByRole("row").filter({ hasText: "HP EliteBook X G1a" });
  await expect(row.getByText("Archived")).toBeVisible();

  await row.getByRole("link").click();
  await page.getByRole("button", { name: "Restore" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Restore device" }).click();
  await expect(page.getByRole("button", { name: "Archive" })).toBeVisible();
  await page.goto("/devices");
  await expect(page.getByRole("link", { name: /HP EliteBook X G1a/ }).first()).toBeVisible();
});

test("the slug can't be edited after creation", async ({ page }) => {
  await page.goto(`/admin/devices/${SLUG}/edit`);
  const form = page.getByRole("form", { name: "Edit device" });
  await expect(form.getByLabel("Name", { exact: true })).toBeVisible();
  await expect(form.getByLabel("Slug", { exact: true })).toHaveCount(0);
});

test("the device list searches by name", async ({ page }) => {
  await page.goto("/admin/devices");
  await page.getByLabel("Search devices", { exact: true }).fill("Latitude");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("link", { name: /Latitude 7455/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /MacBook Air/ })).toHaveCount(0);
});
