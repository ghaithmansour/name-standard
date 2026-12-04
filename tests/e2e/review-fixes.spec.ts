import { expect, test } from "@playwright/test";
import { resetDemo } from "./helpers";

test.skip(!!process.env.E2E_DEMO_PASSCODE, "Runs without a demo passcode");
test.beforeEach(async ({ request }) => resetDemo(request));

test("an unknown address shows a branded not-found page with a way back", async ({ page }) => {
  const res = await page.goto("/no-such-page");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "This page is not part of Name Standard" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to the overview" })).toBeVisible();
});

test("the public verification page has no duplicate element ids on a phone", async ({ page, request }) => {
  const cert = await (await request.post("/api/v1/certificates", { data: { slug: "hp-elitebook-x-g1a-14" } })).json();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/verify/${cert.data.code}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Valid certificate");
  const duplicates = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
    return ids.filter((id, i) => ids.indexOf(id) !== i);
  });
  expect(duplicates).toEqual([]);
});

test("the overview resets the demo data in two clicks", async ({ page, request }) => {
  const ev = (await (await request.get("/api/v1/devices/hp-elitebook-x-g1a-14/evidence")).json()).data;
  const bench = ev.find((e: { type: string }) => e.type === "npu_benchmark");
  await request.patch(`/api/v1/evidence/${bench.id}`, { data: { status: "verified", verifiedBy: "lab" } });
  expect((await (await request.get("/api/v1/devices/hp-elitebook-x-g1a-14")).json()).data.awardedGrade).toBe("gold");

  await page.goto("/");
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await page.getByRole("button", { name: "Confirm reset" }).click();
  await expect(page.getByText("Demo data restored")).toBeVisible();
  expect((await (await request.get("/api/v1/devices/hp-elitebook-x-g1a-14")).json()).data.awardedGrade).toBe("silver");
});
