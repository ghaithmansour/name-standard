import { expect, test } from "@playwright/test";

test("the shell shows the wordmark, the eight module drawers and the comparison tray", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Name Standard home" })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Platform modules" });
  for (const m of ["Overview", "Devices", "Evaluate", "Compare", "Decide", "Certify", "Procure", "Reports"]) {
    await expect(nav.getByRole("link", { name: m })).toBeVisible();
  }
  await expect(nav.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: /Comparison tray: 0 of 4 devices/ })).toBeVisible();
});
