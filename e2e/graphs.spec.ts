// Milestone 6: graph blocks linked to the note's formulas.
import { expect, test, type Page } from "@playwright/test";
import { doc, keys, openNote, press } from "./helpers";

const action = (page: Page, id: string) => page.evaluate((a) => window.__horseAction?.(a as never), id);
const deck = (page: Page) => page.getByRole("complementary", { name: "Properties deck" });
const curve = (page: Page) => page.locator(".graph-block .graph__curve").first();

/** A display formula y = a x² + 1, then Insert ▸ Graph. */
async function graphOfParabola(page: Page) {
  await openNote(page);
  await keys(page, "$");
  await keys(page, "$");
  await keys(page, "y=ax2");
  await press(page, "Space");
  await keys(page, "+1");
  await press(page, "Enter");
  await action(page, "graph");
  await expect(page.locator(".graph-block")).toHaveCount(1);
}

test("Insert ▸ Graph plots the formula above it, linked, with a slider for its free letter", async ({ page }) => {
  await graphOfParabola(page);
  await expect(curve(page)).toHaveAttribute("d", /^M/);
  await expect(deck(page).getByRole("region", { name: "Expressions" }).getByText("linked to the note")).toBeVisible();
  await expect(deck(page).getByLabel("a slider")).toBeVisible();
  expect((await doc(page))[0]).toBe("[display]{y=ax^2+1}"); // the graph goes below the formula
});

test("moving a slider redraws the curve", async ({ page }) => {
  await graphOfParabola(page);
  const before = await curve(page).getAttribute("d");
  await deck(page).getByLabel("a value").fill("3");
  await expect.poll(() => curve(page).getAttribute("d")).not.toBe(before);
});

test("editing the formula in the note redraws the graph", async ({ page }) => {
  await graphOfParabola(page);
  const before = await curve(page).getAttribute("d");
  // Into the display formula (on the line above the graph) and add to it.
  await page.locator(".math-display math-field").click();
  await expect(page.locator(".math-display math-field")).toBeFocused(); // MathLive takes focus a moment after the click
  await page.keyboard.press("End");
  await keys(page, "+5");
  await press(page, "Enter");
  await expect.poll(() => curve(page).getAttribute("d")).not.toBe(before);
});

test("editing the expression in the Graph panel edits the formula in the note", async ({ page }) => {
  await graphOfParabola(page);
  const field = deck(page).locator(".gp-expr math-field").first();
  await field.click();
  await expect(field).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.type("+2", { delay: 40 });
  await expect.poll(async () => (await doc(page))[0]).toBe("[display]{y=ax^2+1+2}");
});

test("a polar formula draws a closed orbit with the focus marked", async ({ page }) => {
  await openNote(page);
  await keys(page, "$");
  await keys(page, "$");
  await keys(page, "r=frac");
  await keys(page, "1");
  await press(page, "Space");
  await keys(page, "1+ecostheta");
  await press(page, "Enter");
  expect((await doc(page))[0]).toBe("[display]{r=\\frac{1}{1+e\\cos\\theta}}");
  await action(page, "graph");
  await expect(page.getByRole("img", { name: "Polar graph" })).toBeVisible();
  await expect(page.locator(".graph__focus")).toHaveCount(1);
  await expect(deck(page).getByLabel("e slider")).toHaveValue("0.5");
});

test("a formula horse can't graph says so in plain words", async ({ page }) => {
  await openNote(page);
  await keys(page, "$");
  await keys(page, "$");
  await keys(page, "y=int");
  await press(page, "Enter");
  await action(page, "graph");
  await expect(page.locator(".graph__errors")).toContainText(/empty slot|can't graph/);
});
