// docs/MATH_INPUT.md, "Keeping Math Mode on (the math lock)" (D-030).
import { expect, test, type Page } from "@playwright/test";
import { doc, keys, mode, openNote, press } from "./helpers";

const lockButton = (page: Page) => page.getByRole("toolbar", { name: "Formatting" }).getByRole("button", { name: "Math Lock" });

/** Click the toolbar's Math Lock button and wait until a formula has the keyboard. */
async function lockOn(page: Page): Promise<void> {
  await lockButton(page).click();
  await expect(page.locator("math-field:focus")).toHaveCount(1);
  await page.waitForTimeout(200);
}

test.beforeEach(async ({ page }) => {
  await openNote(page);
});

test("the button starts a formula on an empty line, stays pressed, and a second click turns it off", async ({ page }) => {
  await expect(lockButton(page)).toHaveAttribute("aria-pressed", "false");
  await lockOn(page);
  await expect(lockButton(page)).toHaveAttribute("aria-pressed", "true");
  expect(await mode(page)).toBe("Math Mode");
  await expect(page.locator(".math-display")).toHaveCount(1);
  await keys(page, "x");
  await page.waitForTimeout(400); // the toggle ignores a repeat within 250 ms (a double ⌘M)
  await lockButton(page).click();
  await expect.poll(() => mode(page)).toBe("Text Mode");
  await expect(lockButton(page)).toHaveAttribute("aria-pressed", "false");
  expect(await doc(page)).toContain("[display]{x}");
});

test("Enter starts a new formula line; each line is its own formula", async ({ page }) => {
  await lockOn(page);
  await keys(page, "a=b");
  await press(page, "Enter");
  expect(await mode(page)).toBe("Math Mode");
  await keys(page, "b=c");
  await press(page, "Enter");
  await keys(page, "c=d");
  const lines = (await doc(page)).filter((b) => b.startsWith("[display]"));
  expect(lines).toEqual(["[display]{a=b}", "[display]{b=c}", "[display]{c=d}"]);
  // Only the line being edited is shaded: it's the one with the keyboard.
  await expect(page.locator(".math-display math-field:focus")).toHaveCount(1);
});

test("Enter on an empty line does nothing, so blank formulas don't pile up", async ({ page }) => {
  await lockOn(page);
  await press(page, "Enter");
  await press(page, "Enter");
  await expect(page.locator(".math-display")).toHaveCount(1);
  expect(await mode(page)).toBe("Math Mode");
});

test("Space at the end of a formula stays in it", async ({ page }) => {
  await lockOn(page);
  await keys(page, "x");
  await press(page, "Space");
  expect(await mode(page)).toBe("Math Mode");
  await keys(page, "y");
  expect((await doc(page)).filter((b) => b.startsWith("[display]"))).toEqual(["[display]{xy}"]);
});

test("Space still moves between slots", async ({ page }) => {
  await lockOn(page);
  await keys(page, "x^2");
  await press(page, "Space");
  await keys(page, "+1");
  expect((await doc(page)).filter((b) => b.startsWith("[display]"))).toEqual(["[display]{x^2+1}"]);
});

test("Backspace in an empty line goes back to the end of the line above", async ({ page }) => {
  await lockOn(page);
  await keys(page, "a");
  await press(page, "Enter");
  await press(page, "Backspace");
  await expect(page.locator(".math-display")).toHaveCount(1);
  expect(await mode(page)).toBe("Math Mode");
  await keys(page, "b");
  expect((await doc(page)).filter((b) => b.startsWith("[display]"))).toEqual(["[display]{ab}"]);
});

test("↑ and ↓ move between formula lines", async ({ page }) => {
  await lockOn(page);
  await keys(page, "a");
  await press(page, "Enter");
  await keys(page, "b");
  await press(page, "ArrowUp"); // to the end of the line above
  await keys(page, "+1");
  await press(page, "ArrowDown"); // to the start of the line below
  await keys(page, "2");
  expect((await doc(page)).filter((b) => b.startsWith("[display]"))).toEqual(["[display]{a+1}", "[display]{2b}"]);
});

test("typing in text while it's on starts a formula with that key", async ({ page }) => {
  await keys(page, "so ");
  await lockButton(page).click();
  await expect(page.locator(".math-inline math-field:focus")).toHaveCount(1);
  await press(page, "Escape"); // out of the formula, into text: the lock stays on
  expect(await mode(page)).toBe("Text Mode");
  await expect(lockButton(page)).toHaveAttribute("aria-pressed", "true");
  await press(page, "Space");
  await keys(page, "y");
  // The formula opens over a few frames, which a busy computer can stretch out.
  await expect.poll(() => mode(page)).toBe("Math Mode");
  await expect.poll(() => doc(page)).toEqual(["so  {y}"]);
});

test("⌘M gets you out and turns the lock off", async ({ page }) => {
  await lockOn(page);
  await keys(page, "x");
  await press(page, "ControlOrMeta+m");
  expect(await mode(page)).toBe("Text Mode");
  await expect(lockButton(page)).toHaveAttribute("aria-pressed", "false");
});
