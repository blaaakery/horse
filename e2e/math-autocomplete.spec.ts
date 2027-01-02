// docs/MATH_INPUT.md, "Autocomplete" and its test cases 2 to 4.
import { expect, test } from "@playwright/test";
import { keys, latex, listOpen, mode, openMath, openNote, press } from "./helpers";

test.beforeEach(async ({ page }) => {
  await openNote(page);
  await openMath(page);
});

test("a list of 2+ letters that match shows suggestions and waits", async ({ page }) => {
  await keys(page, "in");
  expect(await listOpen(page)).toBe(true);
  expect(await latex(page)).toBe("in"); // raw letters until you choose
});

test("Tab inserts the selected suggestion", async ({ page }) => {
  await keys(page, "in");
  await press(page, "Tab");
  expect(await listOpen(page)).toBe(false);
  expect(await latex(page)).toContain("\\int");
});

test("Enter inserts the selected suggestion too", async ({ page }) => {
  await keys(page, "in");
  await press(page, "Enter");
  expect(await latex(page)).toContain("\\int");
});

test("↓ changes the selection before Tab", async ({ page }) => {
  await keys(page, "in");
  await press(page, "ArrowDown");
  await press(page, "Tab");
  expect(await latex(page)).toBe("\\infty");
});

test("test case 3: Esc closes the list and keeps the letters; Math Mode stays", async ({ page }) => {
  await keys(page, "in");
  await press(page, "Escape");
  expect(await listOpen(page)).toBe(false);
  expect(await mode(page)).toBe("Math Mode");
  expect(await latex(page)).toBe("in");
});

test("any non-letter closes the list and keeps the letters", async ({ page }) => {
  await keys(page, "in");
  await keys(page, "+");
  expect(await listOpen(page)).toBe(false);
  expect(await latex(page)).toBe("in+");
});

test("test case 4: alpha becomes α at once, with no list", async ({ page }) => {
  await keys(page, "alpha");
  expect(await listOpen(page)).toBe(false);
  expect(await latex(page)).toBe("\\alpha");
});

test("D-009: a complete word inserts at once when nothing longer starts with it", async ({ page }) => {
  await keys(page, "int");
  expect(await listOpen(page)).toBe(false);
  expect(await latex(page)).toContain("\\int");
});

test("test case 3: int then Cmd+Z gives the letters back as variables and nothing re-inserts", async ({ page }) => {
  await keys(page, "int");
  expect(await latex(page)).toContain("\\int");
  await press(page, "ControlOrMeta+z");
  expect(await latex(page)).toBe("int");
  await page.waitForTimeout(300);
  expect(await latex(page)).toBe("int");
});

test("test case 2: int, then Space walks lower → upper → integrand → differential → after", async ({ page }) => {
  await keys(page, "int"); // the cursor is already in the lower bound
  await keys(page, "0");
  await press(page, "Space");
  await keys(page, "1");
  await press(page, "Space");
  await keys(page, "x");
  await press(page, "Space");
  await keys(page, "x");
  await press(page, "Space"); // leaves the structure
  await keys(page, "+1");
  expect(await latex(page)).toBe("\\int_0^1x\\,dx+1");
});

test("a fast int then Tab never leaves the formula (letters are handled before the key)", async ({ page }) => {
  await page.keyboard.type("int"); // no waiting
  await page.keyboard.press("Tab");
  await page.waitForTimeout(300);
  expect(await mode(page)).toBe("Math Mode");
  expect(await latex(page)).toContain("\\int");
});

test("a Greek name at the end of a word becomes its letter: rtheta, dphi", async ({ page }) => {
  await keys(page, "rtheta");
  expect(await latex(page)).toBe("r\\theta");
  await keys(page, "+dphi");
  expect(await latex(page)).toBe("r\\theta+d\\phi");
});

test("letters typed fast enough to arrive together work: pir is πr", async ({ page }) => {
  await page.keyboard.type("pir");
  await page.waitForTimeout(300);
  expect(await latex(page)).toBe("\\pi r");
});

test("a Greek name waits while it could become a longer one (xepsi → epsilon)", async ({ page }) => {
  await keys(page, "xepsi");
  expect(await latex(page)).toBe("xepsi");
});

test("D-014: a command word right after letters works without a space: 2xint", async ({ page }) => {
  await keys(page, "2xint");
  expect(await latex(page)).toContain("2x\\int");
});

test("D-014: if letters on the way spelled a Greek name, the command takes it back", async ({ page }) => {
  await keys(page, "x");
  await keys(page, "int");
  expect(await latex(page)).toContain("x\\int");
  expect(await latex(page)).not.toContain("\\xi");
});
