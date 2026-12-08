import { expect, test } from "@playwright/test";
import { resetDemo, signInAsStaff } from "./helpers";

test.beforeEach(async ({ request }) => resetDemo(request));

test("an unknown address shows a branded not-found page with a way back", async ({ page }) => {
  const res = await page.goto("/no-such-page");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "This page is not part of Name Standard" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to the overview" })).toBeVisible();
});

test("the public verification page has no duplicate element ids on a phone", async ({ page }) => {
  await signInAsStaff(page);
  const cert = await (await page.request.post("/api/v1/certificates", { data: { slug: "hp-elitebook-x-g1a-14" } })).json();
  await page.context().clearCookies();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/verify/${cert.data.code}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Valid certificate");
  const duplicates = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
    return ids.filter((id, i) => ids.indexOf(id) !== i);
  });
  expect(duplicates).toEqual([]);
});
