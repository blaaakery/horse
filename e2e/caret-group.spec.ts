// While you type inside a structure, a box shows which one; leaving takes it away.
import { expect, test } from "@playwright/test";
import { keys, openMath, openNote, press } from "./helpers";

test("a box marks the structure you're typing in, and Space takes it away", async ({ page }) => {
  await openNote(page);
  await openMath(page);
  const box = page.locator(".math-caret-group");
  await keys(page, "y=");
  await expect(box).toBeHidden(); // top level: nothing to mark

  await keys(page, "vecv");
  await expect(box).toBeVisible();
  const b = (await box.boundingBox())!;
  expect(b.width).toBeGreaterThan(5);
  expect(b.width).toBeLessThan(30); // just the vector, not the whole formula

  await press(page, "Space");
  await expect(box).toBeHidden();

  await keys(page, "+x2"); // the digit opens an exponent
  await expect(box).toBeVisible();
  await keys(page, "+"); // the next key closes it
  await expect(box).toBeHidden();
});

test("the box goes away when you leave the formula", async ({ page }) => {
  await openNote(page);
  await openMath(page);
  await keys(page, "sqrt");
  await expect(page.locator(".math-caret-group")).toBeVisible();
  await press(page, "Escape");
  await expect(page.locator(".math-caret-group")).toBeHidden();
});
