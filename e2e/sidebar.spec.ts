// The window's right column (DESIGN.md "Screen anatomy", D-032): the bench or
// one deck at a time, resizable, remembered.
import { expect, test, type Page } from "@playwright/test";
import { keys, openDeck, openMath, openNote, press } from "./helpers";

const strip = (page: Page) => page.getByRole("navigation", { name: "Sidebar decks" });
const tab = (page: Page, name: string) => strip(page).getByRole("button", { name, exact: true });
const menu = (page: Page, id: string) => page.evaluate((cmd) => window.__horseRun?.(cmd as never), id);
const pane = (page: Page, name: string) => page.getByRole("region", { name: `${name} pane` });

test("a new window shows structure over scratch, and a 30 px tab strip", async ({ page }) => {
  await page.goto("/");
  await expect(tab(page, "Structure and Scratch")).toHaveAttribute("aria-pressed", "true");
  const structure = await pane(page, "Structure").boundingBox();
  const scratch = await pane(page, "Scratch").boundingBox();
  expect(scratch!.y).toBeGreaterThan(structure!.y);
  expect(Math.round((await page.locator(".app__column").boundingBox())!.width)).toBe(380);
  expect(Math.round((await strip(page).boundingBox())!.width)).toBe(30);
});

test("the tab strip switches what the column shows; clicking the open tab closes it", async ({ page }) => {
  await page.goto("/");
  await openDeck(page, "Navigator");
  await expect(tab(page, "Navigator")).toHaveAttribute("aria-pressed", "true");
  await expect(pane(page, "Scratch")).toHaveCount(0);
  await tab(page, "Navigator").click();
  await expect(page.locator(".app__column")).toHaveCount(0);
  await tab(page, "Structure and Scratch").click();
  await expect(pane(page, "Scratch")).toBeVisible();
});

test("clicking a tab doesn't take the cursor out of the page", async ({ page }) => {
  await openNote(page);
  await tab(page, "Styles").click();
  await expect(page.locator(".note")).toBeFocused();
});

test("the view and the width are remembered after a reload", async ({ page }) => {
  await page.goto("/");
  await openDeck(page, "Navigator");
  const line = page.getByRole("separator", { name: "Right column width" });
  await line.focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.reload();
  await expect(page.getByRole("complementary", { name: "Navigator deck" })).toBeVisible();
  expect(Math.round((await page.locator(".app__column").boundingBox())!.width)).toBe(412);
});

test("dragging the line resizes the column, and a double-click resets it", async ({ page }) => {
  await page.goto("/");
  const line = page.getByRole("separator", { name: "Right column width" });
  const box = (await line.boundingBox())!;
  await page.mouse.move(box.x, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + 80, box.y + 200, { steps: 4 });
  await page.mouse.up();
  expect(Math.round((await page.locator(".app__column").boundingBox())!.width)).toBe(300);
  await line.dblclick();
  expect(Math.round((await page.locator(".app__column").boundingBox())!.width)).toBe(380);
});

test("View menu: structure and scratch hide one by one, and the toolbar hides", async ({ page }) => {
  await page.goto("/");
  await menu(page, "view.structure");
  await expect(pane(page, "Structure")).toHaveCount(0);
  await expect(pane(page, "Scratch")).toBeVisible();
  await menu(page, "view.scratch");
  await expect(page.locator(".app__column")).toHaveCount(0);
  await menu(page, "view.toolbar");
  await expect(page.getByRole("toolbar", { name: "Formatting" })).toHaveCount(0);
  await menu(page, "view.toolbar");
  await expect(page.getByRole("toolbar", { name: "Formatting" })).toBeVisible();
});

test("selecting a graph shows its settings, then the bench comes back", async ({ page }) => {
  await openNote(page);
  await openMath(page);
  await keys(page, "y=x2");
  await press(page, "Enter");
  await page.evaluate(() => window.__horseAction?.("graph" as never));
  await expect(page.getByRole("complementary", { name: "Properties deck" })).toBeVisible();
  await page.locator(".note p").first().click();
  await expect(pane(page, "Scratch")).toBeVisible();
});

test("the status bar: words, mode, saved, and a focus timer", async ({ page }) => {
  await openNote(page);
  const bar = page.locator(".statusbar");
  await keys(page, "two words ");
  await expect(bar).toContainText("2 words");
  await expect(bar).toContainText("Not saved yet");
  await expect(bar.locator(".statusbar__mode")).toHaveText("text");
  await openMath(page);
  await expect(bar.locator(".statusbar__mode")).toHaveText("math");
  await press(page, "Enter");
  await menu(page, "tools.focusTimer");
  await page.getByRole("menuitem", { name: "15 min" }).click();
  await expect(bar.getByRole("button", { name: /^15:00 left|^14:5\d left/ })).toBeVisible();
  await expect(page.locator(".note")).toBeFocused();
});

test("page breaks count as pages", async ({ page }) => {
  await openNote(page);
  await keys(page, "one");
  await page.evaluate(() => window.__horseAction?.("pageBreak" as never));
  await keys(page, "two");
  await expect(page.locator(".pane__head").first()).toContainText("2 of 2");
});
