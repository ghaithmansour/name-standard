import { expect, test, type APIRequestContext } from "@playwright/test";
import { resetDemo, staffApi } from "./helpers";

/** A certificate and a procurement analysis exist, so every generator has a subject. */
async function prepare(request: APIRequestContext) {
  await resetDemo(request);
  const staff = await staffApi();
  try {
    const cert = await staff.post("/api/v1/certificates", { data: { slug: "lenovo-thinkpad-p14s-gen6-amd" } });
    expect(cert.ok()).toBeTruthy();
  } finally {
    await staff.dispose();
  }
  const analysis = await request.post("/api/v1/procurement/analyze", {
    data: { title: "Field laptops 2027", organization: "Ministry of Works", orgType: "government", quantity: 250, budgetUsd: 500000, horizonYears: 4, minGrade: "silver" },
  });
  expect(analysis.ok()).toBeTruthy();
}

test.beforeEach(async ({ request }) => prepare(request));

test("each report generator links to a PDF", async ({ page }) => {
  await page.goto("/reports");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Reports");

  await page.getByLabel("Device for the evaluation report").selectOption("dell-latitude-7455");
  const comparison = page.getByRole("region", { name: "Comparison report" });
  await comparison.getByLabel("Add a device to the comparison report").selectOption("dell-latitude-7455");
  await comparison.getByLabel("Add a device to the comparison report").selectOption("lenovo-thinkpad-p14s-gen6-amd");
  await expect(page.getByLabel("Procurement analysis for the report")).toContainText("Field laptops 2027");
  await expect(page.getByLabel("Certificate for the report")).toContainText("Lenovo ThinkPad P14s Gen 6 AMD");

  for (const name of ["Download evaluation PDF", "Download comparison PDF", "Download procurement PDF", "Download certificate PDF"]) {
    const href = await page.getByRole("link", { name }).getAttribute("href");
    expect(href, name).toMatch(/^\/api\/v1\/reports\//);
    const res = await page.request.get(href!);
    expect(res.status(), name).toBe(200);
    expect(res.headers()["content-type"], name).toContain("application/pdf");
  }
});

test("generating a report adds a row to the log", async ({ page }) => {
  await page.goto("/reports");
  const log = page.getByRole("table", { name: "Report log" });
  await expect(page.getByText("No reports have been generated yet.")).toBeVisible();

  await page.getByLabel("Device for the evaluation report").selectOption("dell-latitude-7455");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download evaluation PDF" }).click();
  expect((await download).suggestedFilename()).toMatch(/^name-standard-evaluation-dell-latitude-7455-.*\.pdf$/);

  const row = log.getByRole("row").filter({ hasText: "Dell Latitude 7455" });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Evaluation");
  await expect(row.locator(".mono")).toHaveText(/^[0-9a-f]{12}/);
});
