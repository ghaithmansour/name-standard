import { expect, request, test } from "@playwright/test";
import { resetDemo, signInAsStaff, STAFF_STATE } from "./helpers";

const SLUG = "hp-elitebook-x-g1a-14";

test.beforeEach(async ({ page }) => {
  await resetDemo();
  await signInAsStaff(page);
});

test("verifying evidence in the admin queue re-grades the device", async ({ page }) => {
  await page.goto("/admin/certificates");
  const queue = page.getByRole("region", { name: "Evidence queue" });
  const item = queue.getByRole("listitem").filter({ hasText: "HP EliteBook X G1a" });
  await item.getByRole("button", { name: "Verify by lab" }).click();
  await expect(page.getByText(/Silver → Gold/)).toBeVisible();
  await expect(queue.getByRole("listitem").filter({ hasText: "HP EliteBook X G1a" })).toHaveCount(0);

  await page.goto(`/admin/devices/${SLUG}`);
  await expect(page.getByRole("heading", { name: "HP EliteBook X G1a", level: 1 })).toBeVisible();
  await expect(page.getByRole("img", { name: /^Hallmark strip: .*grade Gold/ })).toBeVisible();
});

test("staff issue and revoke a certificate", async ({ page }) => {
  await page.goto("/admin/certificates");
  await page.getByRole("region", { name: "Evidence queue" }).getByRole("listitem").filter({ hasText: "HP EliteBook X G1a" }).getByRole("button", { name: "Verify by lab" }).click();
  await expect(page.getByText(/Silver → Gold/)).toBeVisible();

  await page.goto(`/admin/devices/${SLUG}`);
  const hallmark = page.getByRole("region", { name: /Hallmark/ });
  await hallmark.getByRole("button", { name: "Issue certificate" }).click();
  const code = hallmark.getByTestId("certificate-code");
  await expect(code).toHaveText(/^NS-/);
  const text = (await code.textContent())!;

  await page.goto("/admin/certificates");
  const row = page.getByRole("row").filter({ hasText: text });
  await row.getByRole("button", { name: /Revoke/ }).click();
  const dialog = page.getByRole("dialog", { name: /Revoke certificate/ });
  await dialog.getByLabel("Reason for revoking").fill("Demonstration of revocation");
  await dialog.getByRole("button", { name: "Revoke certificate" }).click();
  await expect(row).toContainText("Revoked");
});

test("the public device page no longer offers Issue or Re-run", async ({ page }) => {
  await page.goto(`/devices/${SLUG}`);
  await expect(page.getByRole("heading", { name: "HP EliteBook X G1a", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Issue certificate" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Re-run evaluation" })).toHaveCount(0);
});

test("staff add evidence to a device", async ({ page }) => {
  await page.goto(`/admin/devices/${SLUG}`);
  const form = page.getByRole("form", { name: "Add evidence" });
  await form.getByLabel("Type", { exact: true }).selectOption("security_attestation");
  await form.getByLabel("Title", { exact: true }).fill("Second attestation");
  await form.getByLabel("Issuer", { exact: true }).fill("Example Lab");
  await form.getByLabel("URL", { exact: true }).fill("https://example.com/attestation");
  await form.getByLabel("SHA-256", { exact: true }).fill("a".repeat(64));
  await form.getByLabel("Notes", { exact: true }).fill("Added in a test");
  await form.getByRole("button", { name: "Add evidence" }).click();
  await expect(page.getByText("Evidence added.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Evidence" }).getByText("Second attestation")).toBeVisible();
});

test("staff archive and restore a device", async ({ page }) => {
  await page.goto(`/admin/devices/${SLUG}`);
  await page.getByRole("button", { name: "Archive" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Archive device" }).click();
  await expect(page.getByText("Archived", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Restore" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Restore device" }).click();
  await expect(page.getByText("Archived", { exact: true })).toHaveCount(0);
});

test("after a new criteria version, issuing asks before replacing the older-version certificate", async ({ page, baseURL }) => {
  const api = await request.newContext({ baseURL, storageState: STAFF_STATE });
  try {
    const device = (await (await api.get(`/api/v1/devices/${SLUG}`)).json()).data as { evidence: { id: string; status: string }[] };
    for (const e of device.evidence.filter((x) => x.status !== "verified")) {
      const res = await api.patch(`/api/v1/evidence/${e.id}`, { data: { status: "verified", verifiedBy: "lab" } });
      expect(res.ok()).toBeTruthy();
    }
    const issued = await api.post("/api/v1/certificates", { data: { slug: SLUG } });
    expect(issued.ok()).toBeTruthy();
    const oldCode: string = (await issued.json()).data.code;

    const draft = await api.post("/api/v1/frameworks/draft");
    expect(draft.ok()).toBeTruthy();
    const version: string = (await draft.json()).data.definition.version;
    const published = await api.post("/api/v1/frameworks/draft/publish", { data: { confirmVersion: version } });
    expect(published.ok()).toBeTruthy();

    await page.goto(`/devices/${SLUG}`);
    await expect(page.getByTestId("cross-version")).toContainText(/^Certified Gold under NSF .* · scores Gold under NSF /);
    await expect(page.getByRole("button", { name: "Issue certificate" })).toHaveCount(0);

    await page.goto(`/admin/devices/${SLUG}`);
    await page.getByRole("button", { name: "Issue certificate" }).click();
    const dialog = page.getByRole("dialog", { name: "Replace the current certificate?" });
    await expect(dialog).toContainText("This replaces Gold (NSF 1.0, valid until");
    await expect(dialog).toContainText("with Gold (NSF 1.1)");
    await dialog.getByRole("button", { name: "Issue and replace" }).click();
    await expect(page.getByTestId("certificate-code")).not.toHaveText(oldCode);
    await expect(page.getByTestId("certificate-status")).toHaveText("Active");
    await expect(page.getByTestId("cross-version")).toHaveCount(0);
  } finally {
    await api.dispose();
    await resetDemo();
  }
});

test("staff re-run an evaluation from the device page", async ({ page }) => {
  await page.goto(`/admin/devices/${SLUG}`);
  const hallmark = page.getByRole("region", { name: /Hallmark/ });
  await hallmark.getByRole("button", { name: "Re-run evaluation" }).click();
  await expect(page.getByText(/Evaluation re-run: score 84\.2, Silver\. Nothing changed\./)).toBeVisible();
  await expect(hallmark.getByTestId("awarded-grade")).toHaveText("Silver");
});

test("staff reset the demo data after confirming, which undoes their changes", async ({ page }) => {
  await page.goto("/admin/certificates");
  await page.getByRole("region", { name: "Evidence queue" }).getByRole("listitem").filter({ hasText: "HP EliteBook X G1a" }).getByRole("button", { name: "Verify by lab" }).click();
  await expect(page.getByText(/Silver → Gold/)).toBeVisible();
  const grade = async () => (await (await page.request.get(`/api/v1/devices/${SLUG}`)).json()).data.awardedGrade;
  expect(await grade()).toBe("gold");

  await page.goto("/admin");
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await page.getByRole("dialog", { name: "Reset the demo data?" }).getByRole("button", { name: "Reset demo data" }).click();
  await expect(page.getByText("Demo data restored. Staff accounts are unchanged.")).toBeVisible();
  expect(await grade()).toBe("silver");
});
