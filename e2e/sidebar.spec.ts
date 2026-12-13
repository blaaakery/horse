// Milestone 4, step 1: the sidebar shell (DESIGN.md item 7).
import { expect, test } from "@playwright/test";

test("the sidebar is open with the Properties deck, 250 px wide, and a 30 px tab strip", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("complementary", { name: "Properties deck" })).toBeVisible();
  const deck = await page.locator(".sidebar__deck").boundingBox();
  const tabs = await page.locator(".sidebar__tabs").boundingBox();
  expect(Math.round(deck?.width ?? 0)).toBe(250);
  expect(Math.round(tabs?.width ?? 0)).toBe(30);
});

test("the tab strip switches decks and marks the current one", async ({ page }) => {
  await page.goto("/");
  const strip = page.getByRole("navigation", { name: "Sidebar decks" });
  await expect(strip.getByRole("button", { name: "Properties" })).toHaveAttribute("aria-pressed", "true");
  await strip.getByRole("button", { name: "Navigator" }).click();
  await expect(page.getByRole("complementary", { name: "Navigator deck" })).toBeVisible();
  await expect(strip.getByRole("button", { name: "Navigator" })).toHaveAttribute("aria-pressed", "true");
  await expect(strip.getByRole("button", { name: "Properties" })).toHaveAttribute("aria-pressed", "false");
});

test("clicking a deck tab doesn't take the cursor out of the page", async ({ page }) => {
  await page.goto("/");
  await page.locator(".note").click();
  await page.getByRole("button", { name: "Styles" }).click();
  await expect(page.locator(".note")).toBeFocused();
});

test("the chosen deck is remembered after a reload", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Navigator" }).click();
  await page.reload();
  await expect(page.getByRole("complementary", { name: "Navigator deck" })).toBeVisible();
});
