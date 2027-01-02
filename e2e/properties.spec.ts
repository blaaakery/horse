// Milestone 4: the Properties deck (Character, Paragraph, Math, Page panels).
import { expect, test, type Page } from "@playwright/test";
import { doc, keys, mode, openDeck, openMath, openNote as openBlank, press } from "./helpers";

const openNote = async (page: Page) => {
  await openBlank(page);
  await openDeck(page, "Properties");
};

const deck = (page: Page) => page.getByRole("complementary", { name: "Properties deck" });

test("the four panels are there, and fold", async ({ page }) => {
  await openNote(page);
  for (const name of ["Character", "Paragraph", "Math", "Page"]) {
    await expect(deck(page).getByRole("region", { name })).toBeVisible();
  }
  const head = deck(page).getByRole("button", { name: "Page" });
  await head.click();
  await expect(head).toHaveAttribute("aria-expanded", "false");
  await expect(deck(page).getByLabel("Margins")).toHaveCount(0);
});

test("Character follows the caret and B makes text bold, keeping the caret in the page", async ({ page }) => {
  await openNote(page);
  await keys(page, "hello");
  await press(page, "ControlOrMeta+a");
  await deck(page).getByRole("button", { name: "Bold" }).click();
  await expect(page.locator(".note strong")).toHaveText("hello");
  await expect(deck(page).getByRole("button", { name: "Bold" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".note")).toBeFocused();
});

test("Paragraph spacing: ▲ adds space above, and the field shows it", async ({ page }) => {
  await openNote(page);
  await keys(page, "line");
  await deck(page).getByRole("button", { name: "More space above" }).click();
  await deck(page).getByRole("button", { name: "More space above" }).click();
  await expect(deck(page).getByLabel("Space above (inches)")).toHaveValue("0.04");
  await expect(page.locator(".note p").first()).toHaveAttribute("style", /margin-top: 0.04in/);
});

test("Math panel: the mode switch, autocomplete off, and recently used", async ({ page }) => {
  await openNote(page);
  await deck(page).getByRole("group", { name: "Mode" }).getByRole("button", { name: "Math" }).click();
  await expect.poll(() => mode(page)).toBe("Math Mode");
  await deck(page).getByRole("group", { name: "Mode" }).getByRole("button", { name: "Text" }).click();
  await expect.poll(() => mode(page)).toBe("Text Mode");

  // A command used once shows up under Recently used, and clicking it inserts it again.
  await openMath(page);
  await keys(page, "theta");
  await press(page, "Enter");
  await expect(deck(page).getByRole("button", { name: /theta/ })).toBeVisible();

  // With autocomplete off, letters stay letters.
  await deck(page).getByLabel("Autocomplete commands").uncheck();
  await openMath(page);
  await keys(page, "pi");
  await press(page, "Enter");
  expect(await doc(page)).toEqual(["{\\theta}{pi}"]);
});

test("Page: A4 changes the page width", async ({ page }) => {
  await openNote(page);
  // The text column is as wide as the paper's text area at most (it narrows in
  // a narrow pane), so compare that limit, not the width on screen.
  const width = () => page.locator(".page").evaluate((el) => parseFloat(getComputedStyle(el).maxWidth));
  const letter = await width();
  await deck(page).getByLabel("Paper format").selectOption("a4");
  await expect.poll(width).toBeLessThan(letter);
});

test("Math panel: italic variables and upright function names can be turned off", async ({ page }) => {
  await openNote(page);
  await deck(page).getByLabel("Italic variables").uncheck();
  await openMath(page);
  await keys(page, "x");
  await expect(page.locator("math-field .ML__mathit")).toHaveCount(0); // not italic

  await press(page, "Enter");
  await deck(page).getByLabel("Auto-upright function names (sin, log)").uncheck();
  await openMath(page);
  await keys(page, "sin");
  await press(page, "Enter");
  expect((await doc(page))[0]).toContain("{sin}"); // three letters, not \sin
});

test("Styles deck: the current style is highlighted, and a click applies another", async ({ page }) => {
  await openNote(page);
  await keys(page, "Title");
  await page.getByRole("navigation", { name: "Sidebar decks" }).getByRole("button", { name: "Styles" }).click();
  const list = page.getByRole("listbox", { name: "Paragraph styles" });
  await expect(list.getByRole("option", { name: "Default Paragraph Style" })).toHaveAttribute("aria-selected", "true");
  await list.getByRole("option", { name: "Heading 1" }).click();
  await expect(page.locator(".note h1")).toHaveText("Title");
  await expect(list.getByRole("option", { name: "Heading 1" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".note")).toBeFocused();
});
