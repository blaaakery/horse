// The structure pane, the breadcrumb hook's data, ⌘↑ and the Symbols deck
// (ROADMAP Milestone 7, step 2), in a real browser with real MathLive offsets.
import { expect, test, type Page } from "@playwright/test";
import { keys, latex, openDisplay, openMath, openNote as openBlank, press } from "./helpers";

const tab = (page: Page) => page.getByRole("navigation", { name: "Sidebar decks" }).getByRole("button", { name: "Structure", exact: true });
/** A blank note with the structure pane showing. */
async function openNote(page: Page): Promise<void> {
  await openBlank(page);
  await tab(page).click();
  await expect(page.locator(".note")).toBeFocused();
}

const rows = (page: Page) => page.locator(".structure__row");
/** The rows' names and words, without the typeset math. */
const text = async (page: Page): Promise<string[]> =>
  rows(page).evaluateAll((all) =>
    all.map((r) =>
      Array.from(r.children)
        .filter((c) => !c.classList.contains("formula"))
        .map((c) => c.textContent ?? "")
        .join("")
        .replace(/(\S) +/g, "$1 ")
        .trimEnd(),
    ),
  );
const here = (page: Page) => page.locator(".structure__row[aria-current]");
const header = (page: Page) => page.locator(".app__structure .pane__head");

/** Put a whole formula in the field that's open, with the caret at `at`. */
async function setFormula(page: Page, value: string, at?: number): Promise<void> {
  await page.locator("math-field").first().evaluate(
    (m, [value, at]) => {
      const mf = m as HTMLElement & { setValue(v: string): void; position: number; lastOffset: number };
      mf.setValue(value as string);
      mf.position = (at as number | null) ?? mf.lastOffset;
    },
    [value, at ?? null] as const,
  );
}

test("typing an integral shows its parts and follows the caret", async ({ page }) => {
  await openNote(page);
  await expect(page.locator(".app__structure .pane__empty")).toBeVisible();
  await openMath(page);
  await keys(page, "W=int");
  await expect(header(page)).toContainText("inline");
  expect(await text(page)).toEqual([
    "formula",
    "├─",
    "├─",
    "└─ integral",
    "   ├─ lower empty◂ you are here",
    "   ├─ upper empty",
    "   ├─ body empty",
    "   └─ d empty",
  ]);
  await keys(page, "r_1");
  await expect(here(page)).toContainText("lower");
  await press(page, "Space"); // out of the subscript
  await press(page, "Space");
  await expect(here(page)).toContainText("upper");
  await press(page, "Space");
  await expect(here(page)).toContainText("body");
  await keys(page, "GMm/r^2");
  await expect(here(page)).toContainText("power");
  expect((await text(page)).join("\n")).toContain("fraction");
  await press(page, "Space");
  await press(page, "Space");
  await press(page, "Space");
  await expect(here(page)).toContainText("d ");
  await keys(page, "r");
  await press(page, "Shift+Space");
  await expect(here(page)).toContainText("body");
});

test("clicking a row selects that part and keeps the keyboard in the formula", async ({ page }) => {
  await openNote(page);
  await openMath(page);
  await keys(page, "int");
  await keys(page, "a");
  await press(page, "Space");
  await keys(page, "b");
  await rows(page).filter({ hasText: "lower" }).click();
  await expect(page.locator("math-field:focus")).toHaveCount(1);
  await expect(here(page)).toContainText("lower");
  await keys(page, "c");
  expect(await latex(page)).toContain("\\int_{c}^{b}");
});

test("⌘↑ selects one structure further out each time", async ({ page }) => {
  await openNote(page);
  await openMath(page);
  await setFormula(page, "1+\\sqrt{\\frac{x}{2}}", 0);
  await setFormula(page, "1+\\sqrt{\\frac{x}{2}}", 4);
  const selected = () =>
    page.locator("math-field").first().evaluate((m) => {
      const mf = m as HTMLElement & { selection: { ranges: [number, number][] }; getValue(r: [number, number]): string };
      return mf.getValue(mf.selection.ranges[0]!);
    });
  await press(page, "ControlOrMeta+ArrowUp");
  expect(await selected()).toBe("\\frac{x}{2}");
  await press(page, "ControlOrMeta+ArrowUp");
  expect(await selected()).toBe("\\sqrt{\\frac{x}{2}}");
  await expect(here(page)).toContainText("root");
  await press(page, "ControlOrMeta+ArrowUp");
  expect(await selected()).toBe("1+\\sqrt{\\frac{x}{2}}");
});

const SHAPES: [string, string[]][] = [
  ["\\sum_{i=1}^{n}a_i", ["sum", "lower", "upper", "body"]],
  ["\\frac{\\frac{a}{b}}{c}", ["fraction", "numerator", "fraction", "denominator"]],
  ["x^{2^n}", ["power"]],
  ["\\sqrt[3]{y}", ["root", "index", "radicand"]],
  ["\\begin{pmatrix}a & b\\\\ c & \\placeholder{}\\end{pmatrix}", ["matrix", "a11", "a22 empty"]],
  ["g=9.8\\left.\\mathrm{m}/\\mathrm{s}^2\\right.", ["unit"]],
  ["\\vec{\\placeholder{}}", ["vector", "symbol empty"]],
  ["\\log_{\\placeholder{}}8", ["log", "base empty", "argument"]],
  ["\\lim_{x\\to0}\\frac{\\sin x}{x}", ["limit", "variable", "value", "expression"]],
];

test("reads every kind of structure from the live field", async ({ page }) => {
  await openNote(page);
  await openMath(page);
  for (const [value, names] of SHAPES) {
    await setFormula(page, value);
    await press(page, "ArrowLeft"); // any caret move redraws the pane
    await expect
      .poll(async () => {
        const all = (await text(page)).join("\n");
        return names.filter((n) => !all.includes(n));
      }, { message: value })
      .toEqual([]);
  }
});

test("numbered equations, selected formulas and undefined letters", async ({ page }) => {
  await openNote(page);
  await openDisplay(page);
  await keys(page, "F=");
  await keys(page, "mg");
  await page.evaluate(() => (window as unknown as { __horseAction(id: string): void }).__horseAction("numberEquation"));
  await expect(header(page)).toContainText("eq (1)");
  await press(page, "Escape");
  await expect(page.locator(".structure__undefined")).toContainText("undefined so far");
  await expect(page.locator(".structure__undefined .formula")).toHaveCount(2); // m, g

  // Selected as a whole: the tree, without "you are here".
  await press(page, "ArrowUp");
  await press(page, "Escape");
  await press(page, "Backspace");
  await expect(rows(page).first()).toContainText("equation (1)");
  await expect(here(page)).toHaveCount(0);

  await rows(page).filter({ hasText: "├─" }).first().click();
  await expect(page.locator("math-field:focus")).toHaveCount(1);
  await expect(here(page)).toHaveCount(1);
  await press(page, "Escape");

  await page.getByRole("button", { name: "add to symbols" }).click();
  await expect(page.locator(".symbols__row")).toHaveCount(2);
  await expect(page.locator(".structure__undefined")).toHaveCount(0);
});

test("the Symbols deck: constants, values, removing and going to first use", async ({ page }) => {
  await openNote(page);
  await openDisplay(page);
  await keys(page, "F=G");
  await press(page, "Escape");
  await keys(page, "text");
  await page.evaluate(() => (window as unknown as { __horseRun(id: string): void }).__horseRun("view.symbols"));
  const deck = page.locator(".symbols");

  await deck.getByRole("textbox", { name: "Search constants" }).fill("gravitational");
  await deck.getByRole("button", { name: "Add gravitational constant" }).click();
  await expect(deck.getByRole("textbox", { name: "Value of G" })).toHaveValue("6.6743e-11");
  await expect(deck.getByRole("textbox", { name: "Unit of G" })).toHaveValue("N m^2/kg^2");

  await deck.getByRole("textbox", { name: "New letter" }).fill("v_0");
  await press(page, "Enter");
  const value = deck.getByRole("textbox", { name: "Value of v_0" });
  await value.fill("3×10^8");
  await value.blur();
  await expect(value).toHaveValue("300000000");
  await value.fill("fast");
  await value.blur();
  await expect(deck.getByText("Not a number yet")).toBeVisible();

  await deck.getByRole("button", { name: "Remove v_0" }).click();
  await expect(deck.locator(".symbols__row")).toHaveCount(1);
  await deck.getByRole("button", { name: "Undo" }).click();
  await expect(deck.locator(".symbols__row")).toHaveCount(2);

  await deck.getByRole("button", { name: "Go to first use of G" }).click();
  await tab(page).click();
  await expect(header(page)).toContainText("display");
});
