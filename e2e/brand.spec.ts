import { expect, test } from "@playwright/test";

test("the Horse wordmark sits at the top of the window, above the toolbar", async ({ page }) => {
  await page.goto("/");
  const bar = page.locator(".brandbar");
  await expect(bar.getByRole("img", { name: "Horse" })).toBeVisible();
  const barBox = await bar.boundingBox();
  const toolbarBox = await page.locator(".fmtbar").boundingBox();
  expect(barBox!.y).toBe(0);
  expect(toolbarBox!.y).toBeGreaterThanOrEqual(barBox!.y + barBox!.height);
});
