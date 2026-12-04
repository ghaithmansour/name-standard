import { expect, test } from "@playwright/test";
import { resetDemo } from "./helpers";

test.beforeEach(async ({ request }) => resetDemo(request));

async function fillGovernmentLaptopBrief(page: import("@playwright/test").Page) {
  await page.goto("/decide");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Decide");
  await page.getByRole("radio", { name: "Government" }).check();
  await page.getByLabel("Fleet size").fill("2000");
  await page.getByRole("checkbox", { name: "Secure operations" }).check();
  await page.getByRole("checkbox", { name: "AI laptop", exact: true }).check();
  await page.getByRole("checkbox", { name: "AI 2-in-1", exact: true }).check();
  await page.getByRole("radio", { name: "Silver", exact: true }).check();
  await page.getByRole("button", { name: "Rank devices" }).click();
}

test("decide ranks a government secure-operations laptop fleet and explains exclusions", async ({ page }) => {
  await fillGovernmentLaptopBrief(page);

  const shortlist = page.getByRole("region", { name: "Shortlist" });
  const first = shortlist
    .getByRole("listitem")
    .filter({ has: page.getByTestId("rank") })
    .first();
  await expect(first.getByTestId("rank")).toHaveText("1");
  await expect(first.getByRole("list", { name: "Reasons" }).getByRole("listitem").first()).toBeVisible();

  const excluded = page.getByRole("region", { name: "Excluded devices" });
  await expect(excluded).toContainText("AI workstation is not an allowed form factor");

  await expect(page.getByRole("region", { name: "Rules applied" })).toContainText("Government weight profile");
  await expect(page.getByText("Sample rules").first()).toBeVisible();

  const procure = page.getByRole("link", { name: "Start procurement" });
  const href = (await procure.getAttribute("href")) ?? "";
  const params = new URL(href, "http://x").searchParams;
  expect(params.get("orgType")).toBe("government");
  expect(params.get("quantity")).toBe("2000");
  expect(params.get("minGrade")).toBe("silver");
  expect(params.get("categories")).toBe("ai_laptop,ai_2in1");
});

test("compare top 3 adds the leaders to the tray and opens the comparison", async ({ page }) => {
  await fillGovernmentLaptopBrief(page);
  await expect(page.getByRole("region", { name: "Shortlist" })).toBeVisible();
  await page.getByRole("button", { name: "Compare top 3" }).click();
  await expect(page).toHaveURL(/\/compare\?d=/);
  expect(new URL(page.url()).searchParams.get("d")?.split(",")).toHaveLength(3);
  await expect(page.getByRole("link", { name: /Comparison tray: 3 of 4 devices/ })).toBeVisible();
});
