// Milestone 3, step 5: the barn. In a plain browser there's no disk, so
// these cover the screen itself; the grid of real notes is checked in the app.
import { expect, test } from "@playwright/test";

test("the page opens straight to the note, with no Barn", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".note")).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Barn" })).toHaveCount(0);
});

test("?start shows the barn with an empty list", async ({ page }) => {
  await page.goto("/?start");
  const start = page.getByRole("dialog", { name: "Barn" });
  await expect(start).toBeVisible();
  await expect(start.getByText("No recent horses yet.")).toBeVisible();
  await expect(start.getByText("Nothing here yet")).toBeVisible();
  await expect(start.getByRole("button", { name: "Open File" })).toBeVisible();
  await expect(start.getByRole("button", { name: "New horse" })).toBeVisible();
  await expect(start.getByRole("button", { name: "New stall" })).toBeVisible();
  // Back and Forward start out disabled: there's nowhere to go yet.
  await expect(start.getByRole("button", { name: "Back" })).toBeDisabled();
  await expect(start.getByRole("button", { name: "Forward" })).toBeDisabled();
});

test("Esc goes back to the note", async ({ page }) => {
  await page.goto("/?start");
  await expect(page.getByRole("dialog", { name: "Barn" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Barn" })).toHaveCount(0);
  await expect(page.locator(".note")).toBeVisible();
});

test("New horse starts a blank note and closes the barn", async ({ page }) => {
  await page.goto("/?start");
  await page.getByRole("button", { name: "New horse" }).click();
  await expect(page.getByRole("dialog", { name: "Barn" })).toHaveCount(0);
  await expect(page).toHaveTitle("Untitled — horse");
});

test("the search box filters, and says so when nothing matches", async ({ page }) => {
  await page.goto("/?start");
  await page.getByLabel("Search").fill("zzz");
  await expect(page.getByText("No stalls or horses match your search.")).toBeVisible();
});

test("a stall name is checked before anything is made", async ({ page }) => {
  await page.goto("/?start");
  await page.getByRole("button", { name: "New stall" }).click();
  await page.getByLabel("Stall name").fill("a/b");
  await page.keyboard.press("Enter");
  await expect(page.getByText("can't contain")).toBeVisible();
  // Esc closes just the name box, not the whole Barn.
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Stall name")).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Barn" })).toBeVisible();
});

test("keys typed while it's open don't reach the note underneath", async ({ page }) => {
  await page.goto("/?start");
  await expect(page.getByRole("dialog", { name: "Barn" })).toBeVisible();
  await page.keyboard.type("hello");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(page.locator(".note")).toHaveText("");
  await expect(page).toHaveTitle("Untitled — horse"); // no unsaved dot
});

test("closing it puts the cursor in the page, so you can type straight away", async ({ page }) => {
  await page.goto("/?start");
  await expect(page.getByRole("dialog", { name: "Barn" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".note")).toBeFocused();
  await page.keyboard.type("ready");
  await expect(page.locator(".note")).toHaveText("ready");
});

test("the Barn button at the top of the editor opens the barn", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("dialog", { name: "Barn" })).toHaveCount(0);
  await page.getByRole("button", { name: "Barn" }).click();
  await expect(page.getByRole("dialog", { name: "Barn" })).toBeVisible();
});

test("right-clicking the barn's background offers New horse and New stall; Esc closes just the menu", async ({ page }) => {
  await page.goto("/?start");
  const barn = page.getByRole("dialog", { name: "Barn" });
  await barn.locator(".start__grid").click({ button: "right", position: { x: 300, y: 200 } });
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem", { name: "New horse" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "New stall" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(barn).toBeVisible();
  // New stall from the menu opens the name box.
  await barn.locator(".start__grid").click({ button: "right", position: { x: 300, y: 200 } });
  await menu.getByRole("menuitem", { name: "New stall" }).click();
  await expect(page.getByLabel("Stall name")).toBeVisible();
});
