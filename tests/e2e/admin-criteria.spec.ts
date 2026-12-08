import { expect, request, test } from "@playwright/test";
import { resetDemo, signInAsStaff, STAFF_STATE } from "./helpers";

const SLUG = "hp-elitebook-x-g1a-14";

test.beforeEach(async ({ page }) => {
  await resetDemo();
  await signInAsStaff(page);
});

test.afterAll(async () => {
  await resetDemo();
});

/** Issue a certificate under the active version, as the staff API does for the certify spec. */
async function issueCertificate(baseURL: string | undefined): Promise<string> {
  const api = await request.newContext({ baseURL, storageState: STAFF_STATE });
  try {
    const device = (await (await api.get(`/api/v1/devices/${SLUG}`)).json()).data as { evidence: { id: string; status: string }[] };
    for (const e of device.evidence.filter((x) => x.status !== "verified")) {
      const res = await api.patch(`/api/v1/evidence/${e.id}`, { data: { status: "verified", verifiedBy: "lab" } });
      expect(res.ok()).toBeTruthy();
    }
    const issued = await api.post("/api/v1/certificates", { data: { slug: SLUG } });
    expect(issued.ok()).toBeTruthy();
    return (await issued.json()).data.code as string;
  } finally {
    await api.dispose();
  }
}

test("staff start a draft, raise the Gold minimum, preview the grade changes and publish", async ({ page, baseURL }) => {
  const code = await issueCertificate(baseURL);

  await page.goto("/admin/criteria");
  await expect(page.getByRole("region", { name: "Active version" })).toContainText("v1.0");
  await page.getByRole("button", { name: "Start a draft" }).click();
  await expect(page).toHaveURL(/\/admin\/criteria\/draft$/);
  await expect(page.getByRole("heading", { name: "Draft v1.1", level: 1 })).toBeVisible();

  const goldMin = page.getByRole("region", { name: "Gold grade" }).locator('[id="field-grades.1.minScore"]');
  await goldMin.fill("85");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("All changes saved.")).toBeVisible();

  await page.getByRole("button", { name: "Preview changes" }).click();
  await expect(page).toHaveURL(/\/admin\/criteria\/draft\/preview$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/\d+ devices? changes? grade: \d+ down/);
  await expect(page.getByRole("row").filter({ hasText: /Down: Gold → Silver/ }).first()).toBeVisible();

  await page.getByRole("button", { name: "Publish v1.1" }).click();
  const dialog = page.getByRole("dialog", { name: "Publish v1.1?" });
  await expect(dialog).toContainText("Publishing makes v1.1 active and re-scores every device. Existing certificates stay valid until they expire.");
  const heading = (await page.getByRole("heading", { level: 1 }).textContent())!;
  await expect(dialog).toContainText(`${heading}.`);
  await expect(dialog).toContainText(/\d+ devices? keeps? (its|their) grade\./);
  const confirm = dialog.getByRole("button", { name: "Publish v1.1" });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel("Type 1.1 to confirm").fill("1.1");
  await confirm.click();
  await expect(page).toHaveURL(/\/admin\/criteria$/);
  await expect(page.getByText(/Published v1\.1\./)).toBeVisible();
  await expect(page.getByRole("region", { name: "Active version" })).toContainText("v1.1");
  await expect(page.getByRole("region", { name: "Retired versions" })).toContainText("v1.0");

  await page.goto("/evaluate");
  await expect(page.getByText("NSF v1.1").first()).toBeVisible();

  await page.goto(`/verify/${code}`);
  await expect(page.getByText("Valid", { exact: true }).first()).toBeVisible();

  await page.goto("/admin/criteria/1.0");
  await expect(page.getByRole("heading", { name: /v1\.0/, level: 1 })).toBeVisible();
  await page.goto("/admin/criteria/9.9");
  await expect(page.getByRole("heading", { name: "This page is not part of Name Standard" })).toBeVisible();
});

test("a draft with weights that don't add up can be saved but not previewed", async ({ page, baseURL }) => {
  const api = await request.newContext({ baseURL, storageState: STAFF_STATE });
  expect((await api.post("/api/v1/frameworks/draft")).ok()).toBeTruthy();
  await api.dispose();

  await page.goto("/admin/criteria/draft");
  const weights = page.getByRole("region", { name: "Dimension weights" });
  const hardware = weights.getByLabel("Hardware performance", { exact: true });
  const original = await hardware.inputValue();
  await hardware.fill("3");
  await expect(weights.getByRole("status")).toHaveText(/Total \d+% — must be 100%/);
  const problems = page.getByRole("region", { name: "Problems to fix" });
  await expect(problems).toContainText("Dimension weights add up to");
  await expect(page.getByRole("button", { name: "Preview changes" })).toBeDisabled();

  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Draft saved.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Preview changes" })).toBeDisabled();

  // The listed problem points at the weights.
  await problems.getByRole("link", { name: /Dimension weights/ }).click();
  await expect(hardware).toBeFocused();

  await hardware.fill(original);
  await expect(weights.getByRole("status")).toHaveText("Total 100%");
  await expect(page.getByRole("button", { name: "Preview changes" })).toBeDisabled(); // unsaved
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("button", { name: "Preview changes" })).toBeEnabled();
});

test("discarding a draft returns to the active version only", async ({ page }) => {
  await page.goto("/admin/criteria");
  await page.getByRole("button", { name: "Start a draft" }).click();
  await expect(page).toHaveURL(/\/admin\/criteria\/draft$/);

  await page.goto("/admin/criteria");
  const draft = page.getByRole("region", { name: "Draft" });
  await expect(draft).toContainText("v1.1");
  await draft.getByRole("button", { name: /Discard/ }).click();
  await page.getByRole("dialog", { name: "Discard draft v1.1?" }).getByRole("button", { name: "Discard draft" }).click();
  await expect(page.getByRole("button", { name: "Start a draft" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Open/ })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Active version" })).toContainText("v1.0");
});
