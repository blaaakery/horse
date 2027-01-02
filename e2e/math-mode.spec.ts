// docs/MATH_INPUT.md, "Entering and leaving Math Mode".
import { expect, test } from "@playwright/test";
import { doc, keys, latex, mode, openDisplay, openMath, openNote, press } from "./helpers";

test.beforeEach(async ({ page }) => {
  await openNote(page);
});

test("$ in Text Mode makes an inline field and enters Math Mode; the $ is not inserted", async ({ page }) => {
  expect(await mode(page)).toBe("Text Mode");
  await openMath(page);
  expect(await mode(page)).toBe("Math Mode");
  await expect(page.locator(".math-inline math-field")).toBeFocused();
  expect(await latex(page)).toBe("");
});

test("$$ at the start of an empty paragraph makes a display block", async ({ page }) => {
  await openDisplay(page);
  await expect(page.locator(".math-display")).toHaveCount(1);
  await expect(page.locator(".math-inline")).toHaveCount(0);
  expect(await mode(page)).toBe("Math Mode");
  await keys(page, "x^2");
  expect(await doc(page)).toContain("[display]{x^2}");
});

test("$$ after text stays inline", async ({ page }) => {
  await keys(page, "so ");
  await openMath(page);
  await keys(page, "$");
  await expect(page.locator(".math-display")).toHaveCount(0);
  await expect(page.locator(".math-inline")).toHaveCount(1);
});

test("Cmd+M in Text Mode makes a field; in Math Mode it leaves with the caret after it", async ({ page }) => {
  await press(page, "ControlOrMeta+m");
  expect(await mode(page)).toBe("Math Mode");
  await keys(page, "x");
  await press(page, "ControlOrMeta+m");
  expect(await mode(page)).toBe("Text Mode");
  await keys(page, "z");
  expect(await doc(page)).toEqual(["{x}z"]);
});

test("Enter in Math Mode (no list open) leaves with the caret after the field", async ({ page }) => {
  await openMath(page);
  await keys(page, "x");
  await press(page, "Enter");
  expect(await mode(page)).toBe("Text Mode");
  await keys(page, "z");
  expect(await doc(page)).toEqual(["{x}z"]);
});

test("Esc in Math Mode (no list open) leaves with the caret after the field", async ({ page }) => {
  await openMath(page);
  await keys(page, "x");
  await press(page, "Escape");
  expect(await mode(page)).toBe("Text Mode");
  await keys(page, "z");
  expect(await doc(page)).toEqual(["{x}z"]);
});

test("→ at the end of the field leaves it", async ({ page }) => {
  await openMath(page);
  await keys(page, "x");
  await press(page, "ArrowRight");
  expect(await mode(page)).toBe("Text Mode");
  await keys(page, "z");
  expect(await doc(page)).toEqual(["{x}z"]);
});

test("← at the start of the field leaves it, caret before", async ({ page }) => {
  await openMath(page);
  await keys(page, "x");
  await press(page, "ArrowLeft");
  expect(await mode(page)).toBe("Math Mode"); // caret moved from after x to before it
  await press(page, "ArrowLeft");
  expect(await mode(page)).toBe("Text Mode");
  await keys(page, "z");
  expect(await doc(page)).toEqual(["z{x}"]);
});

test("\\$ in Text Mode types a literal dollar sign", async ({ page }) => {
  await keys(page, "cost \\$5");
  expect(await mode(page)).toBe("Text Mode");
  expect(await doc(page)).toEqual(["cost $5"]);
});

test("Backspace into a field from the right selects it; a second Backspace deletes it", async ({ page }) => {
  await openMath(page);
  await keys(page, "x");
  await press(page, "Escape");
  await press(page, "Backspace");
  await expect(page.locator(".math-inline.is-selected")).toHaveCount(1);
  expect(await doc(page)).toEqual(["{x}"]);
  await press(page, "Backspace");
  await expect(page.locator(".math-inline")).toHaveCount(0);
});

test("the toolbar button is pressed in Math Mode and turns it on and off", async ({ page }) => {
  const button = page.getByRole("button", { name: "Math Lock" });
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await button.click();
  await expect.poll(() => mode(page)).toBe("Math Mode");
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await page.waitForTimeout(400); // the toggle ignores a repeat within 250 ms (a double ⌘M)
  await button.click();
  await expect.poll(() => mode(page)).toBe("Text Mode");
  await expect(button).toHaveAttribute("aria-pressed", "false");
});

test("Backspace at the start of a formula leaves Math Mode (D-012)", async ({ page }) => {
  // A formula you just opened is removed.
  await openMath(page);
  await press(page, "Backspace");
  expect(await mode(page)).toBe("Text Mode");
  await expect(page.locator(".math-inline")).toHaveCount(0);
  // With contents, the formula stays and the caret goes before it.
  await openMath(page);
  await keys(page, "xy");
  await press(page, "ArrowLeft");
  await press(page, "ArrowLeft");
  await press(page, "Backspace");
  expect(await mode(page)).toBe("Text Mode");
  await keys(page, "z");
  expect(await doc(page)).toEqual(["z{xy}"]);
});

test("↓ leaves a formula to its end and ↑ to its start (D-016)", async ({ page }) => {
  await openMath(page);
  await keys(page, "x+y");
  await press(page, "Escape");
  await press(page, "ArrowLeft");
  await press(page, "ArrowUp");
  expect(await mode(page)).toBe("Text Mode");
  await keys(page, "B");
  await press(page, "ArrowRight");
  await press(page, "ArrowDown");
  expect(await mode(page)).toBe("Text Mode");
  await keys(page, "A");
  expect(await doc(page)).toEqual(["B{x+y}A"]);
});

test("in Text Mode Tab types a tab and keeps focus in the note", async ({ page }) => {
  await keys(page, "a");
  await press(page, "Tab");
  await keys(page, "b");
  expect(await doc(page)).toEqual(["a\tb"]);
  await expect(page.locator(".note")).toBeFocused();
});

test("display math: leaving goes to the line below or above, and Backspace in an empty one undoes $$", async ({ page }) => {
  await keys(page, "top");
  await press(page, "Enter");
  await openDisplay(page);
  await keys(page, "x^2");
  await press(page, "Escape"); // below
  await keys(page, "under");
  await press(page, "ArrowUp"); // back into the formula
  await press(page, "ArrowUp"); // out, above
  await keys(page, "!");
  expect(await doc(page)).toEqual(["top!", "[display]{x^2}", "under"]);

  // A second $$ on a new empty line above the first formula.
  await press(page, "Enter");
  await openDisplay(page);
  await press(page, "Backspace");
  await expect(page.locator(".math-display")).toHaveCount(1);
  await keys(page, "plain");
  expect(await doc(page)).toEqual(["top!", "plain", "[display]{x^2}", "under"]);
});

test("letters typed right after $ or $$, before the formula is ready, still go into it", async ({ page }) => {
  await page.keyboard.type("$W=mg"); // no pause at all
  await page.waitForTimeout(300);
  expect(await doc(page)).toEqual(["{W=mg}"]);
  await press(page, "Enter");
  await press(page, "Enter");
  await page.keyboard.type("$$ab");
  await page.waitForTimeout(300);
  expect((await doc(page))[1]).toBe("[display]{ab}");
});
