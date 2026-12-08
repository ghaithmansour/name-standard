import { expect, test } from "@playwright/test";
import { resetDemo } from "./helpers";

test.beforeEach(async ({ request }) => resetDemo(request));

test("the framework explorer lists the five dimensions with their weights and the Gold gates", async ({ page }) => {
  await page.goto("/evaluate");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Evaluation engine");

  const weights = page.getByRole("list", { name: "Dimension weights" });
  const expected: [string, string][] = [
    ["Hardware performance", "30%"],
    ["AI capability", "30%"],
    ["Security", "20%"],
    ["Manageability", "10%"],
    ["Business usability", "10%"],
  ];
  await expect(weights.getByRole("listitem")).toHaveCount(5);
  for (const [label, weight] of expected) {
    await expect(weights.getByRole("listitem").filter({ hasText: label })).toContainText(weight);
  }

  const gold = page.getByTestId("grade-row-gold");
  await expect(gold).toContainText("80–89.9");
  for (const gate of ["Evidence verified by manufacturer or lab", "NPU ≥ 40 TOPS", "Security ≥ 75", "TPM 2.0 or equivalent", "Secure boot"]) {
    await expect(gold).toContainText(gate);
  }

  // Criteria mappings are described in plain language.
  await expect(page.getByRole("region", { name: "Hardware performance criteria" })).toContainText("4 cores scores 0");
  await expect(page.getByText("Sample criteria").first()).toBeVisible();
});

test("the evaluate page lists recent evaluations and offers no way to run one", async ({ page }) => {
  await page.goto("/evaluate");
  await expect(page.getByRole("heading", { name: "Recent evaluations" })).toBeVisible();
  await expect(page.getByLabel("Device to evaluate")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Run evaluation" })).toHaveCount(0);
});
