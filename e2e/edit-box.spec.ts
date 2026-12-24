// The faint box around the part of a formula being typed in (D-077).
import { expect, test, type Page } from "@playwright/test";
import { keys, openNote, press } from "./helpers";

const box = (page: Page) => page.locator(".note math-field .horse-edit-box");

test("a vector is boxed while you're inside it, and not after", async ({ page }) => {
  await openNote(page);
  await keys(page, "$a+");
  await expect(box(page)).toHaveCount(0);
  await keys(page, "vec");
  await expect(box(page)).toHaveCount(1); // around the empty slot
  await keys(page, "v");
  const one = (await box(page).boundingBox())!;
  await keys(page, "+w");
  const wide = (await box(page).boundingBox())!;
  expect(one.width).toBeGreaterThan(8);
  expect(wide.width).toBeGreaterThan(one.width * 2); // it grows with what's typed
  const field = (await page.locator(".note math-field").boundingBox())!;
  expect(wide.x).toBeGreaterThan(field.x + 20); // and leaves the "a +" out
  await press(page, "Space");
  await expect(box(page)).toHaveCount(0);
  await keys(page, "+x^n");
  await press(page, "Space");
  await expect(box(page)).toHaveCount(0);
  await press(page, "ArrowLeft");
  await expect(box(page)).toHaveCount(1); // back into the exponent with the arrow keys
});

test("a unit and an integrand are boxed; leaving the formula takes the box away", async ({ page }) => {
  await openNote(page);
  await keys(page, "$g=9.8unit");
  await keys(page, "kg");
  await expect(box(page)).toHaveCount(1);
  await press(page, "Escape");
  await expect(box(page)).toHaveCount(0);
  await keys(page, " $int");
  const lower = (await box(page).boundingBox())!;
  await keys(page, "0");
  await press(page, "Space");
  await keys(page, "1");
  const upper = (await box(page).boundingBox())!;
  expect(upper.y).toBeLessThan(lower.y);
  await press(page, "Space");
  await keys(page, "x+y");
  expect((await box(page).boundingBox())!.x).toBeGreaterThan(upper.x);
});

test("the box follows the letters when the page is zoomed, and in scratch", async ({ page }) => {
  await openNote(page);
  await keys(page, "$x+vec");
  await keys(page, "ab");
  const fits = async () => {
    const b = (await box(page).boundingBox())!;
    const f = (await page.locator(".note math-field").boundingBox())!;
    // Its right edge is the end of the formula.
    expect(Math.abs(b.x + b.width - (f.x + f.width))).toBeLessThan(6);
  };
  await fits();
  await page.evaluate(() => window.__horseRun?.("view.zoomIn"));
  await page.waitForTimeout(200);
  await keys(page, "c");
  await fits();
  const line = page.locator(".scratch__field math-field").first();
  await line.click();
  await keys(page, "vec");
  await keys(page, "v");
  await expect(line.locator(".horse-edit-box")).toHaveCount(1);
  await expect(box(page)).toHaveCount(0);
});
