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

test("every module names itself in the browser tab", async ({ page }) => {
  const pages: [string, string][] = [
    ["/", "Name Standard"],
    ["/devices", "Devices · Name Standard"],
    ["/evaluate", "Evaluate · Name Standard"],
    ["/compare", "Compare · Name Standard"],
    ["/decide", "Decide · Name Standard"],
    ["/certify", "Certify · Name Standard"],
    ["/procure", "Procure · Name Standard"],
    ["/reports", "Reports · Name Standard"],
  ];
  for (const [path, title] of pages) {
    await page.goto(path);
    await expect(page, path).toHaveTitle(title);
  }
});
