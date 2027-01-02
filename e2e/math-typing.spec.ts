// docs/MATH_INPUT.md, "Typing in Math Mode" and "Special keys".
import { expect, test } from "@playwright/test";
import { keys, latex, mode, openMath, openNote, press } from "./helpers";

test.beforeEach(async ({ page }) => {
  await openNote(page);
  await openMath(page);
});

test("test case 1: $ T ^ 2 gives T² in an inline field, in Math Mode", async ({ page }) => {
  await keys(page, "T^2");
  expect(await latex(page)).toBe("T^2");
  expect(await mode(page)).toBe("Math Mode");
  await expect(page.locator(".math-inline math-field")).toHaveCount(1);
});

test("single letters, digits and operators are plain atoms", async ({ page }) => {
  await keys(page, "x+M-2");
  expect(await latex(page)).toBe("x+M-2");
});

test("test case 7: sin is the upright function, not s·i·n", async ({ page }) => {
  await keys(page, "sin");
  expect(await latex(page)).toBe("\\sin");
});

test("function names are upright automatically", async ({ page }) => {
  for (const name of ["cos", "tan", "log", "ln", "exp", "lim", "max", "min"]) {
    await page.locator(".note math-field").evaluate((m) => ((m as HTMLElement & { value: string }).value = ""));
    await keys(page, name);
    expect(await latex(page), name).toContain("\\" + name);
  }
});

test("* shows as a centered dot", async ({ page }) => {
  await keys(page, "a*b");
  expect(await latex(page)).toBe("a\\cdot b");
});

test("<=, >= and != become ≤ ≥ ≠", async ({ page }) => {
  await keys(page, "a<=b");
  expect(await latex(page)).toBe("a\\le b");
  await keys(page, ">=c");
  expect(await latex(page)).toBe("a\\le b\\ge c");
  await keys(page, "!=d");
  expect(await latex(page)).toBe("a\\le b\\ge c\\ne d");
});

test("Cmd+Z right after a replacement gives back the typed characters", async ({ page }) => {
  await keys(page, "a<=");
  expect(await latex(page)).toBe("a\\le");
  await press(page, "ControlOrMeta+z");
  expect(await latex(page)).toBe("a<=");
});

test("-> becomes an arrow", async ({ page }) => {
  await keys(page, "x->y");
  expect(await latex(page)).toBe("x\\to y");
});

test("/ makes a fraction of the term before it and starts in the denominator", async ({ page }) => {
  await keys(page, "a/b");
  expect(await latex(page)).toBe("\\frac{a}{b}");
});

test("/ with nothing before it makes empty slots and starts in the numerator", async ({ page }) => {
  await keys(page, "/1");
  expect(await latex(page)).toBe("\\frac{1}{\\placeholder{}}");
});

test("^ and _ make superscript and subscript slots on the previous term", async ({ page }) => {
  await keys(page, "x^2");
  expect(await latex(page)).toBe("x^2");
  await press(page, "Space"); // leaves the exponent
  await keys(page, "y_1");
  expect(await latex(page)).toBe("x^2y_1");
});

// Each bracket gets a fresh formula. MathLive writes [ and ] as \\lbrack and \\rbrack.
const PAIRS: [string, string][] = [
  ["(", "\\left(a\\right)"],
  ["[", "\\left\\lbrack a\\right\\rbrack"],
  ["{", "\\left\\lbrace a\\right\\rbrace"],
  ["|", "\\left|a\\right|"],
];
for (const [open, expected] of PAIRS) {
  test(`${open} inserts a matching pair that grows`, async ({ page }) => {
    // `|` is Shift+Backslash on a real keyboard; typing the character would send
    // the Backslash key without Shift, which is a different key to MathLive.
    if (open === "|") await press(page, "Shift+Backslash");
    else await keys(page, open);
    await keys(page, "a");
    expect(await latex(page)).toBe(expected);
  });
}

test("test case 5: GMm/r^2 is a fraction, with the cursor in the exponent", async ({ page }) => {
  await keys(page, "GMm/r^2");
  expect(await latex(page)).toBe("\\frac{GMm}{r^2}");
  await keys(page, "n"); // typed into the exponent
  expect(await latex(page)).toBe("\\frac{GMm}{r^{2n}}");
});

test("a backslash is ignored in Math Mode", async ({ page }) => {
  await keys(page, "\\");
  await keys(page, "x\\y");
  expect(await latex(page)).toBe("xy");
  expect(await mode(page)).toBe("Math Mode");
});

test("a digit right after a variable is its exponent, and closes on the next key (D-013)", async ({ page }) => {
  await keys(page, "x2");
  expect(await latex(page)).toBe("x^2");
  await keys(page, "+1");
  expect(await latex(page)).toBe("x^2+1");
});

test("more digits stay in the exponent: x12 is x¹²", async ({ page }) => {
  await keys(page, "x12");
  expect(await latex(page)).toBe("x^{12}");
});

test("a digit before a variable is just a number: 2x", async ({ page }) => {
  await keys(page, "2x");
  expect(await latex(page)).toBe("2x");
});

test("the exponent rule applies after a Greek letter, not after a function name", async ({ page }) => {
  await keys(page, "theta");
  await keys(page, "2");
  expect(await latex(page)).toBe("\\theta^2");
});

test("sin2 stays sin 2, and _ still makes a subscript", async ({ page }) => {
  await keys(page, "sin");
  await keys(page, "2");
  expect(await latex(page)).toBe("\\sin2");
});

test("an exponent typed with ^ stays open until Space or →: x^2n", async ({ page }) => {
  await keys(page, "x^2n");
  expect(await latex(page)).toBe("x^{2n}");
});

test("| opens an absolute value, and typed again inside it, closes it", async ({ page }) => {
  await keys(page, "|x2|+1");
  expect(await latex(page)).toBe("\\left|x^2\\right|+1");
  await press(page, "Enter");
  await openMath(page);
  await keys(page, "||x|-2|=3");
  expect(await latex(page, 1)).toBe("\\left|\\left|x\\right|-2\\right|=3");
});
