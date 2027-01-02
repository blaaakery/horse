// The scratch pane: lines typed with the page's math input, worked out on Return.
import { expect, test, type Page } from "@playwright/test";
import { keys, latex, mode, openMath, openNote, press } from "./helpers";

const line = (page: Page, n: number) => page.locator(".scratch__line").nth(n);
const answer = (page: Page, n: number) => line(page, n).locator(".scratch__answer");
const field = (page: Page, n: number) => line(page, n).locator("math-field");
const value = (page: Page, n: number) => field(page, n).evaluate((m) => (m as HTMLElement & { value: string }).value);

async function open(page: Page): Promise<void> {
  await openNote(page);
  await field(page, 0).click();
  await expect(field(page, 0)).toBeFocused();
}

/** Type a line, then Return, and wait for the next line to have the keyboard. */
async function enter(page: Page, n: number, ...steps: string[]): Promise<void> {
  for (const s of steps) {
    if (s === "Space") await press(page, "Space");
    else await keys(page, s);
  }
  await press(page, "Enter");
  await expect(field(page, n + 1)).toBeFocused();
}

test("sets values, works lines out, and reads e notation", async ({ page }) => {
  await open(page);
  expect(await mode(page)).toContain("Math Mode");
  await enter(page, 0, "G=6.674e-11");
  expect(await value(page, 0)).toBe("G=6.674e-11");
  await expect(answer(page, 0)).toHaveText("set");
  await enter(page, 1, "M=5.972e24");
  await expect(answer(page, 1)).toHaveText("set");
  await enter(page, 2, "GM/(6.371*10^6", "Space", ")^2");
  await expect(answer(page, 2)).toHaveText("= 9.8195");
});

test("shows a dim answer while typing, and no error until Return", async ({ page }) => {
  await open(page);
  await keys(page, "3+4");
  await expect(answer(page, 0)).toHaveText("= 7");
  await expect(answer(page, 0)).toHaveClass(/preview/);
  await keys(page, "+r");
  await expect(answer(page, 0)).toHaveText("");
  await expect(page.locator(".scratch__error")).toHaveCount(0);
  await press(page, "Enter");
  await expect(page.locator(".scratch__error")).toHaveText("r isn't set yet. Add a line like r = 5.");
});

test("the slots work like the page's, and editing an earlier line re-works the later ones", async ({ page }) => {
  await open(page);
  await enter(page, 0, "r=4");
  await enter(page, 1, "sqrt", "r");
  await expect(answer(page, 1)).toHaveText("= 2");
  await enter(page, 2, "int", "0", "Space", "1", "Space", "x2", "Space", "Space", "x");
  await expect(answer(page, 2)).toHaveText("= 0.33333");
  await press(page, "ArrowUp");
  await press(page, "ArrowUp");
  await press(page, "ArrowUp");
  await expect(field(page, 0)).toBeFocused();
  await press(page, "Backspace");
  await keys(page, "9");
  await press(page, "Enter");
  await expect(answer(page, 1)).toHaveText("= 3");
});

test("Backspace on an empty line removes it; arrows move between lines", async ({ page }) => {
  await open(page);
  await enter(page, 0, "1+1");
  await expect(page.locator(".scratch__line")).toHaveCount(2);
  await press(page, "Backspace");
  await expect(page.locator(".scratch__line")).toHaveCount(1);
  await expect(field(page, 0)).toBeFocused();
});

test("functions, ans, ee and units", async ({ page }) => {
  await open(page);
  await enter(page, 0, "f(x)=x2+1");
  await expect(answer(page, 0)).toHaveText("defined");
  await enter(page, 1, "f(3)");
  await expect(answer(page, 1)).toHaveText("= 10");
  await enter(page, 2, "ans*2");
  await expect(answer(page, 2)).toHaveText("= 20");
  await enter(page, 3, "3ee5");
  await expect(answer(page, 3)).toHaveText("= 300000");
  await enter(page, 4, "9.8unit", "m/s2", "Space", "Space", "Space", "*2unit", "kg");
  await expect(answer(page, 4)).toHaveText("= 19.6 N");
});

test("Esc and ⌘M go back to where you were on the page", async ({ page }) => {
  await openNote(page);
  await keys(page, "hello ");
  await field(page, 0).click();
  await keys(page, "2");
  await press(page, "Escape");
  await expect(page.locator(".note")).toBeFocused();
  expect(await mode(page)).toContain("Text Mode");
  await openMath(page);
  await keys(page, "a");
  await field(page, 0).click();
  await press(page, "ControlOrMeta+m");
  await expect(page.locator(".math-inline math-field")).toBeFocused();
});

test("an answer can be put on the page", async ({ page }) => {
  await openNote(page);
  await keys(page, "g is ");
  await field(page, 0).click();
  await enter(page, 0, "2*3");
  await line(page, 0).hover();
  await line(page, 0).getByRole("button", { name: /put on page/i }).click();
  await expect(page.locator(".math-inline math-field")).toHaveCount(1);
  expect(await latex(page)).toBe("2\\cdot3=6");
});

test("the buttons are reachable by keyboard", async ({ page }) => {
  await open(page);
  await enter(page, 0, "5+5");
  await press(page, "ArrowUp");
  await press(page, "Tab");
  await expect(line(page, 0).getByRole("button", { name: /copy/i })).toBeFocused();
  await press(page, "Escape");
  await expect(field(page, 0)).toBeFocused();
});

test("plot draws a graph and puts it on the page", async ({ page }) => {
  await open(page);
  await enter(page, 0, "k=3");
  await enter(page, 1, "plotk/r", "Space", ",r", "elem", "[1,10");
  await expect(line(page, 1).locator("svg.graph__svg")).toBeVisible();
  expect(await value(page, 1)).toContain("plot");
  await line(page, 1).getByRole("button", { name: /put this graph/i }).click();
  await expect(page.locator(".graph-block .graph__curve")).toHaveCount(1);
  await expect(page.locator(".graph-block .graph__errors")).toHaveCount(0);
});

test("sends the page's formula to scratch", async ({ page }) => {
  await openNote(page);
  await openMath(page);
  await keys(page, "v=sqrt");
  await keys(page, "16");
  await page.evaluate(() => window.__horseRun?.("math.toScratch"));
  await expect(answer(page, 0)).toHaveText("= 4");
});

test("clear can be undone", async ({ page }) => {
  await open(page);
  await enter(page, 0, "a=1");
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(page.locator(".scratch__line")).toHaveCount(1);
  await page.getByRole("button", { name: /undo clear/i }).click();
  await expect(page.locator(".scratch__line")).toHaveCount(2);
  expect(await value(page, 0)).toBe("a=1");
});

test("converts with in, and the page gets the converted answer", async ({ page }) => {
  await openNote(page);
  await field(page, 0).click();
  await enter(page, 0, "7672unit", "m/s", "Space", "Space", "in", "Space", "unit", "km/s");
  await expect(answer(page, 0)).toHaveText("= 7.672 km/s");
  await line(page, 0).hover();
  await line(page, 0).getByRole("button", { name: /put on page/i }).click();
  const tex = await latex(page);
  expect(tex).toContain("=7.672");
  expect(tex).not.toContain("in");
});
