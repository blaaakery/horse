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

test("Add Expression…: what you type goes in the new field, and a stray key never deletes the graph", async ({ page }) => {
  await graphOfParabola(page);
  await page.locator(".graph-block svg").first().click();
  await page.keyboard.type("q");
  await expect(page.locator(".graph-block")).toHaveCount(1);
  await deck(page).getByRole("button", { name: "Add Expression…" }).click();
  await expect(deck(page).getByLabel("Expression 2").locator("visible=true").first()).toBeFocused();
  await page.keyboard.type("y=2x", { delay: 40 });
  await expect(page.locator(".graph-block .graph__curve")).toHaveCount(2);
  await press(page, "Backspace");
  await expect(page.locator(".graph-block")).toHaveCount(1);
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

const svg = (page: Page) => page.locator(".graph-block .graph__svg");
const box = async (page: Page) => (await svg(page).boundingBox())!;
const xFrom = async (page: Page) => Number(await deck(page).getByLabel("x from").inputValue());
const xTo = async (page: Page) => Number(await deck(page).getByLabel("x to").inputValue());
const undo = (page: Page) => press(page, "ControlOrMeta+z");

async function drag(page: Page, from: [number, number], by: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0] + by[0], from[1] + by[1], { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(200);
}

test("dragging a selected graph pans it, as one undo step", async ({ page }) => {
  await graphOfParabola(page);
  const [before, b] = [await xFrom(page), await box(page)];
  await drag(page, [b.x + b.width / 2, b.y + 100], [120, 0]);
  expect(await xFrom(page)).toBeLessThan(before);
  await expect(page.locator(".graph-block")).toHaveCount(1); // panned, not dragged away
  await undo(page);
  expect(await xFrom(page)).toBeCloseTo(before, 4);
  await expect(page.locator(".graph-block")).toHaveCount(1);
});

test("+, −, 0 and arrows work on a selected graph, and Esc gives the arrows back", async ({ page }) => {
  await graphOfParabola(page);
  const width = (await xTo(page)) - (await xFrom(page));
  await press(page, "+");
  expect((await xTo(page)) - (await xFrom(page))).toBeLessThan(width);
  await press(page, "-");
  expect((await xTo(page)) - (await xFrom(page))).toBeCloseTo(width, 3);
  await press(page, "0");
  await expect(page.locator(".graph-block")).toHaveCount(1);

  const b = await box(page);
  await page.mouse.click(b.x + b.width / 2, b.y + 40);
  await page.waitForTimeout(200);
  const from = await xFrom(page);
  await press(page, "ArrowRight");
  expect(await xFrom(page)).toBeGreaterThan(from);
  await press(page, "Escape");
  const after = await xFrom(page);
  await press(page, "ArrowUp"); // leaves the graph
  await expect(page.locator(".graph-block")).not.toHaveClass(/is-selected/);
  await page.locator(".graph-block .graph__svg").click();
  expect(await xFrom(page)).toBeCloseTo(after, 6);
});

test("⌘-scroll zooms around the pointer; a plain scroll doesn't", async ({ page }) => {
  await graphOfParabola(page);
  const b = await box(page);
  const width = (await xTo(page)) - (await xFrom(page));
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.wheel(0, -100);
  await page.waitForTimeout(400);
  expect((await xTo(page)) - (await xFrom(page))).toBeCloseTo(width, 6);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -40);
  await page.mouse.wheel(0, -40);
  await page.keyboard.up("Control");
  await page.waitForTimeout(500);
  expect((await xTo(page)) - (await xFrom(page))).toBeLessThan(width);
  await undo(page);
  expect((await xTo(page)) - (await xFrom(page))).toBeCloseTo(width, 3);
});

test("the eight handles resize, showing the size while dragging", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await graphOfParabola(page);
  await expect(page.locator(".graph__handle")).toHaveCount(8);
  const h = (await page.locator('[data-handle="1,1"]').boundingBox())!;
  await page.mouse.move(h.x + 3, h.y + 3);
  await page.mouse.down();
  await page.mouse.move(h.x - 93, h.y - 45, { steps: 6 });
  await expect(page.locator(".graph__size")).toContainText(/× .* in/);
  await page.mouse.up();
  await expect(deck(page).getByLabel("Width (inches)")).toHaveValue("4.5");
  await expect(deck(page).getByLabel("Height (inches)")).toHaveValue("3");
  await undo(page);
  await expect(deck(page).getByLabel("Width (inches)")).toHaveValue("6.5");
});

test("hovering reads points off the curve and names the special ones", async ({ page }) => {
  await openNote(page);
  await action(page, "graph");
  await page.locator(".graph__entry math-field").waitFor();
  await expect(page.locator(".graph__entry math-field")).toBeFocused();
  await keys(page, "x^2");
  await press(page, "ArrowRight");
  await keys(page, "-4");
  await press(page, "Enter");
  await expect(page.locator(".graph__entry")).toHaveCount(0);
  const b = await box(page);
  // Find the zero at x = 2 from the axis ranges.
  const [x0, x1] = [await xFrom(page), await xTo(page)];
  const y0 = Number(await deck(page).getByLabel("y from").inputValue());
  const y1 = Number(await deck(page).getByLabel("y to").inputValue());
  await page.mouse.move(b.x + ((2 - x0) / (x1 - x0)) * b.width + 3, b.y + (y1 / (y1 - y0)) * b.height + 2);
  await expect(page.locator(".graph__trace text")).toHaveText("zero (2, 0)");
});

test("several expressions get a legend; points, vertical lines and shading draw", async ({ page }) => {
  await graphOfParabola(page);
  for (const text of ["x=3", "(1,2)", "y<1"]) {
    await deck(page).getByRole("button", { name: "Add Expression…" }).click();
    const field = deck(page).locator(".gp-expr math-field").last();
    await field.click();
    await expect(field).toBeFocused();
    await page.keyboard.type(text, { delay: 40 });
    await page.waitForTimeout(200);
  }
  await expect(page.locator(".graph__legend")).toHaveCount(1);
  await expect(page.locator(".graph__point")).toHaveCount(1);
  await expect(page.locator(".graph__shade")).toHaveCount(1);
  await expect(page.locator(".graph__errors")).toHaveCount(0);
});

test("a slider on the graph writes one undo step when let go, in step with the panel", async ({ page }) => {
  await graphOfParabola(page);
  const slider = page.getByLabel("a on the graph");
  const s = (await slider.boundingBox())!;
  const y = s.y + s.height / 2;
  await page.mouse.move(s.x + s.width * 0.55, y);
  await page.mouse.down();
  await page.mouse.move(s.x + s.width * 0.9, y, { steps: 10 });
  await expect.poll(async () => Number(await deck(page).getByLabel("a value").inputValue())).toBeGreaterThan(5);
  await page.mouse.up();
  await page.waitForTimeout(200);
  await undo(page);
  await expect(deck(page).getByLabel("a value")).toHaveValue("1");
  await expect(page.locator(".graph-block")).toHaveCount(1);
});

test("play sweeps a variable and stops on a click", async ({ page }) => {
  await graphOfParabola(page);
  await page.getByRole("button", { name: "Play a" }).click();
  const first = await curve(page).getAttribute("d");
  await expect.poll(() => curve(page).getAttribute("d")).not.toBe(first);
  await page.mouse.click(5, 300);
  await expect(page.locator('[data-play="a"]')).toHaveAttribute("aria-label", "Play a");
  const stopped = await curve(page).getAttribute("d");
  await page.waitForTimeout(300);
  expect(await curve(page).getAttribute("d")).toBe(stopped);
});

test("play is off with Reduce Motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await graphOfParabola(page);
  await expect(page.getByRole("button", { name: "Play a" })).toBeDisabled();
});

test("on paper there are no handles or sliders, and the colors are light", async ({ page }) => {
  await graphOfParabola(page);
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".graph__handles")).toBeHidden();
  await expect(page.locator(".graph__sliders")).toBeHidden();
  await expect(page.locator(".graph__tools")).toBeHidden();
  expect(await page.locator(".graph__bg").evaluate((e) => getComputedStyle(e).fill)).toBe("rgb(255, 255, 255)");
});

test("typing in the panel's boxes keeps focus and doesn't pile up undo steps", async ({ page }) => {
  await graphOfParabola(page);
  const name = deck(page).getByLabel("x axis name");
  await name.click();
  await page.keyboard.type("time", { delay: 40 });
  await expect(name).toBeFocused();
  await expect(name).toHaveValue("time");
  await page.locator(".graph-block .graph__svg").click();
  await undo(page);
  await expect(name).toHaveValue("");
});
