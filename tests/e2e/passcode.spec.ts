import { expect, test } from "@playwright/test";
import { resetDemo } from "./helpers";

const PASSCODE = process.env.E2E_DEMO_PASSCODE;
test.skip(!PASSCODE, "Run with E2E_DEMO_PASSCODE set (the dev server must be started with the same DEMO_PASSCODE)");
test.beforeEach(async ({ request }) => resetDemo(request, PASSCODE));

test("a protected write asks for the passcode, rejects a wrong one and succeeds with the right one", async ({ page }) => {
  await page.goto("/devices/hp-elitebook-x-g1a-14");
  const benchmark = page.getByRole("list", { name: "Evidence" }).getByRole("listitem").filter({ hasText: "Independent NPU benchmark report" });
  await benchmark.getByRole("button", { name: "Verify by lab" }).click();

  const dialog = page.getByRole("dialog", { name: "Enter the demo passcode" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Passcode").fill("wrong-passcode");
  await dialog.getByRole("button", { name: "Continue" }).click();

  const wrong = dialog.getByText("That passcode was not accepted");
  await expect(wrong).toBeVisible();
  // Print copper: 4.8:1 on the white dialog, above the AA minimum.
  await expect(wrong).toHaveCSS("color", "rgb(168, 95, 51)");
  await dialog.getByLabel("Passcode").fill(PASSCODE!);
  await dialog.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("region", { name: /^Hallmark/ }).getByTestId("awarded-grade")).toHaveText("Gold");
});

test("reading needs no passcode", async ({ page }) => {
  await page.goto("/devices");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Devices");
  const res = await page.request.get("/api/v1/devices");
  expect(res.ok()).toBe(true);
});
