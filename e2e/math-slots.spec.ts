// docs/MATH_INPUT.md, "Structures and slots" and the unit/text groups.
import { expect, test } from "@playwright/test";
import { doc, keys, latex, mode, openMath, openNote, press } from "./helpers";

test.beforeEach(async ({ page }) => {
  await openNote(page);
  await openMath(page);
});

test("Shift-Space goes back to the previous slot", async ({ page }) => {
  await keys(page, "int");
  await keys(page, "0");
  await press(page, "Space");
  await keys(page, "1");
  await press(page, "Shift+Space");
  await keys(page, "5");
  expect(await latex(page)).toContain("_{05}^1");
});

test("Tab and Shift-Tab move between slots like Space", async ({ page }) => {
  await keys(page, "int");
  await keys(page, "0");
  await press(page, "Tab");
  await keys(page, "1");
  expect(await latex(page)).toContain("_0^1");
});

test("Space inside an exponent leaves it first: x^2 Space +1 is x²+1", async ({ page }) => {
  await keys(page, "x^2");
  await press(page, "Space");
  await keys(page, "+1");
  expect(await latex(page)).toBe("x^2+1");
});

test("Space nested in a slot leaves one level at a time", async ({ page }) => {
  await keys(page, "int");
  await press(page, "Space"); // lower → upper
  await press(page, "Space"); // upper → integrand
  await keys(page, "GMm/r^2");
  await press(page, "Space"); // leaves the exponent
  await press(page, "Space"); // leaves the fraction
  await press(page, "Space"); // → differential
  await keys(page, "r");
  expect(await latex(page)).toContain("\\frac{GMm}{r^2}\\,dr");
});

test("outside any slot, Space in the middle of a formula only separates words", async ({ page }) => {
  await keys(page, "ab");
  await press(page, "ArrowLeft"); // between a and b
  await press(page, "Space");
  expect(await mode(page)).toBe("Math Mode");
  expect(await latex(page)).toBe("ab"); // a separator, nothing visible
});

test("D-011: Space at the very end leaves the formula with no space typed", async ({ page }) => {
  await keys(page, "pir^2"); // no Space needed after a Greek name
  await press(page, "Space"); // leaves the exponent
  await press(page, "Space"); // end of the formula: leaves it
  expect(await mode(page)).toBe("Text Mode");
  await keys(page, ",");
  expect(await doc(page)).toEqual(["{\\pi r^2},"]);
});

test("empty slots are allowed when leaving: an indefinite integral", async ({ page }) => {
  await keys(page, "int");
  await keys(page, "x");
  await press(page, "Escape");
  expect(await mode(page)).toBe("Text Mode");
  const value = (await doc(page))[0];
  expect(value).toContain("\\int");
  expect(value).toContain("\\placeholder{}");
});

test("unit opens an upright group inside the formula (D-015)", async ({ page }) => {
  await keys(page, "g=9.8unit"); // no Space before it: Space at the end would leave the formula
  await keys(page, "m/s2");
  expect(await latex(page)).toBe("g=9.8\\left.\\mathrm{\\frac{m}{s^2}}\\right.");
});

test("text works like unit, and what follows the group is normal math again", async ({ page }) => {
  await keys(page, "text");
  await keys(page, "kg");
  await press(page, "Space");
  await keys(page, "+x");
  expect(await latex(page)).toBe("\\left.\\mathrm{kg}\\right.+x");
});

test("test case 6: Cmd+M in Math Mode leaves with the cursor after the field", async ({ page }) => {
  await keys(page, "x");
  await press(page, "ControlOrMeta+m");
  expect(await mode(page)).toBe("Text Mode");
  await expect(page.getByRole("button", { name: "Math Lock" })).toHaveAttribute("aria-pressed", "false");
  await keys(page, "z");
  expect(await doc(page)).toEqual(["{x}z"]);
});
