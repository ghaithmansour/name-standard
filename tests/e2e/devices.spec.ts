import { expect, test } from "@playwright/test";
import { resetDemo } from "./helpers";

test.beforeEach(async ({ request }) => resetDemo(request));

const catalogue = (page: import("@playwright/test").Page) => page.getByRole("region", { name: "Device catalogue" });

test("filtering by grade shows only the Platinum device", async ({ page }) => {
  await page.goto("/devices?grade=platinum");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Devices");
  const cards = catalogue(page).getByRole("article");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("HP ZBook Ultra");
  await expect(page.getByLabel("Grade")).toHaveValue("platinum");
});

test("searching for thinkpad shows three devices", async ({ page }) => {
  await page.goto("/devices");
  await expect(catalogue(page).getByRole("article")).toHaveCount(17);
  await page.getByRole("searchbox", { name: "Search" }).fill("thinkpad");
  await page.getByRole("button", { name: "Show devices" }).click();
  await expect(page).toHaveURL(/[?&]q=thinkpad/);
  const cards = catalogue(page).getByRole("article");
  await expect(cards).toHaveCount(3);
  for (const card of await cards.all()) await expect(card).toContainText("ThinkPad");
});

test("a held-back device is marked with its score range", async ({ page }) => {
  await page.goto("/devices?q=elitebook+x");
  const card = catalogue(page).getByRole("article").filter({ hasText: "HP EliteBook X G1a" });
  await expect(card).toContainText("84.2");
  await expect(card).toContainText("In the Gold range");
  await card.getByRole("link", { name: /HP EliteBook X G1a/ }).click();
  await expect(page).toHaveURL(/\/devices\/hp-elitebook-x-g1a-14$/);
});

test("adding two devices fills two of the four tray cells", async ({ page }) => {
  await page.goto("/devices");
  const add = catalogue(page).getByRole("button", { name: /^Add to comparison/ });
  await add.first().click();
  await expect(page.getByRole("link", { name: /Comparison tray: 1 of 4 devices/ })).toBeVisible();
  await add.first().click();
  await expect(page.getByRole("link", { name: /Comparison tray: 2 of 4 devices/ })).toBeVisible();
  await expect(page.getByRole("banner")).toContainText("2 of 4");
});

test("a search with no matches explains how to recover", async ({ page }) => {
  await page.goto("/devices?q=zzzz-no-such-device");
  await expect(page.getByRole("heading", { name: "No devices match" })).toBeVisible();
  await page.getByRole("link", { name: "Clear filters" }).first().click();
  await expect(catalogue(page).getByRole("article")).toHaveCount(17);
});
