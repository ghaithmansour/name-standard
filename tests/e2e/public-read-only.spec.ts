import { expect, test } from "@playwright/test";
import { resetDemo, signInAsStaff } from "./helpers";

const SLUG = "hp-elitebook-x-g1a-14";

test.beforeEach(async () => resetDemo());

test("no public page offers a write control", async ({ page }) => {
  for (const path of ["/", `/devices/${SLUG}`, "/evaluate", "/certify", "/compare"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /Issue certificate|Re-run evaluation|Run evaluation|Verify by|Reject|Revoke|Reset demo/ }), path).toHaveCount(0);
  }
});

test("write APIs refuse visitors", async ({ request }) => {
  const res = await request.post("/api/v1/evaluations", { data: { slug: SLUG } });
  expect(res.status()).toBe(401);
  expect((await res.json()).error.code).toBe("staff_session_required");
});

test("an archived device's page says it was withdrawn", async ({ page, browser, baseURL }) => {
  await signInAsStaff(page);
  const res = await page.request.post(`/api/v1/devices/${SLUG}/archive`, { data: { archived: true } });
  expect(res.ok()).toBeTruthy();

  const visitor = await browser.newContext({ baseURL });
  try {
    const p = await visitor.newPage();
    await p.goto(`/devices/${SLUG}`);
    await expect(p.getByRole("heading", { name: "HP EliteBook X G1a", level: 1 })).toBeVisible();
    await expect(p.getByText("This device has been withdrawn from the catalogue. Its certificates stay verifiable until they expire or are revoked.")).toBeVisible();
    await expect(p.getByRole("button", { name: /Add to comparison/ })).toHaveCount(0);
  } finally {
    await visitor.close();
  }
});

test("a comparison that holds an archived device drops it with a note and compares the rest", async ({ page, browser, baseURL }) => {
  const rivals = ["lenovo-thinkpad-p14s-gen6-amd", "dell-latitude-7455"];
  const visitor = await browser.newContext({ baseURL });
  try {
    const p = await visitor.newPage();
    // The visitor put the device in the comparison tray before staff archived it.
    await p.goto("/");
    await p.evaluate((slugs) => localStorage.setItem("ns.compareTray", JSON.stringify(slugs)), [SLUG, ...rivals]);

    await signInAsStaff(page);
    const res = await page.request.post(`/api/v1/devices/${SLUG}/archive`, { data: { archived: true } });
    expect(res.ok()).toBeTruthy();

    await p.goto("/compare");
    await expect(p).toHaveURL(new RegExp(`d=${SLUG}`));
    await expect(p.getByText(/^HP EliteBook X G1a .+ has been withdrawn from the catalogue, so it was left out of the comparison\.$/)).toBeVisible();
    await expect(p.getByRole("table", { name: "Device comparison" }).getByTestId("compare-device")).toHaveCount(2);
    await expect.poll(() => p.evaluate(() => JSON.parse(localStorage.getItem("ns.compareTray") ?? "[]"))).toEqual(rivals);
  } finally {
    await visitor.close();
  }
});
