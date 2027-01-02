// Your own commands (the Math deck) and templates (File ▸ New / Save as Template).
import { expect, test, type Page } from "@playwright/test";
import { doc, keys, latex, mode, openDeck, openMath, openNote, press } from "./helpers";

const deckOf = async (page: Page) => {
  await openDeck(page, "Math");
  return page.getByRole("complementary", { name: "Math deck" });
};
const yours = async (page: Page) => (await deckOf(page)).getByRole("region", { name: "Your commands" });

/** Write a command in the deck's form: `formula` is typed into its math field. */
async function addCommand(page: Page, code: string, formula: string): Promise<void> {
  const section = await yours(page);
  await section.getByRole("button", { name: "New command" }).click();
  await section.getByLabel("Word to type").fill(code);
  await section.locator("math-field").click();
  await keys(page, formula);
  await section.getByRole("button", { name: "Save" }).click();
}

test("a new command works like a built-in one, with its box as a slot, and ⌘Z gives the word back", async ({ page }) => {
  await openNote(page);
  await addCommand(page, "kepler", "T=?a");
  await expect((await yours(page)).getByRole("button", { name: /^kepler/ })).toBeVisible();

  await page.locator(".note").click();
  await openMath(page);
  await keys(page, "kepler");
  await expect.poll(() => latex(page)).toBe("T=\\placeholder{}a");
  await keys(page, "4");
  await press(page, "Space"); // out of the last slot, to the end of what was inserted
  await keys(page, "+1");
  expect(await latex(page)).toBe("T=4a+1");

  await press(page, "Enter");
  await openMath(page);
  await keys(page, "kepler");
  await press(page, "ControlOrMeta+z");
  await expect.poll(() => latex(page, 1)).toBe("kepler");
});

test("a command made while a formula is open works in that formula, and shows in the list", async ({ page }) => {
  await openNote(page);
  await openMath(page);
  await keys(page, "x=");
  await addCommand(page, "gravk", "Gm");
  // Saving puts you back in the formula you came from.
  await expect.poll(() => mode(page)).toBe("Math Mode");
  await keys(page, "gra");
  await expect(page.locator(".suggestions")).toContainText("gravk");
  await press(page, "Tab");
  expect(await latex(page)).toBe("x=Gm");
});

test("Make a command from this formula fills the form in", async ({ page }) => {
  await openNote(page);
  await openMath(page);
  await keys(page, "E=mc^2");
  const section = await yours(page);
  await section.getByRole("button", { name: "Make a command from this formula" }).click();
  await expect(section.getByLabel("Word to type")).toBeFocused();
  await expect.poll(() => section.locator("math-field").evaluate((m) => (m as HTMLElement & { value: string }).value)).toBe("E=mc^2");
  await keys(page, "rest");
  await press(page, "Enter");
  await expect(section.getByRole("button", { name: /^rest/ })).toBeVisible();
});

test("the code is checked as you type, and remove can be undone", async ({ page }) => {
  await openNote(page);
  const section = await yours(page);
  await section.getByRole("button", { name: "New command" }).click();
  const word = section.getByLabel("Word to type");
  await word.fill("int");
  await expect(section.getByText("already built in")).toBeVisible();
  await word.fill("a1");
  await expect(section.getByText("Letters only")).toBeVisible();
  await word.fill("integral");
  await expect(section.getByText("“int” will now wait")).toBeVisible();
  await section.getByRole("button", { name: "Cancel" }).click();

  await addCommand(page, "rhs", "v^2");
  await section.getByRole("button", { name: "Change rhs" }).click();
  await section.getByLabel("Command name").fill("Speed squared");
  await section.getByRole("button", { name: "Save" }).click();
  await expect(section.getByRole("button", { name: /^rhs.*Speed squared/ })).toBeVisible();

  await section.getByRole("button", { name: "Remove rhs" }).click();
  await expect(section.getByRole("button", { name: /^rhs/ })).toHaveCount(0);
  await section.getByRole("button", { name: "Undo" }).click();
  await expect(section.getByRole("button", { name: /^rhs/ })).toBeVisible();

  // Still there after a reload, and clicking it puts it in the note.
  await page.reload();
  await page.locator(".note").click();
  await (await yours(page)).getByRole("button", { name: /^rhs/ }).click();
  await expect.poll(() => doc(page)).toEqual(["{v^2}"]);
});

const run = (page: Page, id: string) =>
  page.evaluate((i) => (window as unknown as { __horseRun: (id: string) => void }).__horseRun(i), id);

test("new from template: type to filter, Return picks, and it's a real note", async ({ page }) => {
  await openNote(page);
  await run(page, "file.newFromTemplate");
  const dialog = page.getByRole("dialog", { name: "New from Template" });
  await expect(dialog.getByLabel("Find a template")).toBeFocused();
  await expect(dialog.getByRole("option")).toHaveCount(9);
  await page.keyboard.type("astro");
  await press(page, "Enter");
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".note h1")).toHaveText("Astronomy formula sheet");
  expect(await page.locator(".note math-field").count()).toBeGreaterThan(30);
});

test("every built-in template loads with no formula errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Each template changes the note, and the browser stand-in asks before leaving it.
  page.on("dialog", (d) => void d.accept());
  await openNote(page);
  for (let i = 0; i < 9; i++) {
    await run(page, "file.newFromTemplate");
    const dialog = page.getByRole("dialog", { name: "New from Template" });
    for (let k = 0; k < i; k++) await page.keyboard.press("ArrowRight");
    const name = (await dialog.locator('[aria-selected="true"] .tpl__name').textContent())!;
    await press(page, "Enter");
    await expect(dialog).toHaveCount(0);
    await expect(page.locator(".note h1")).toHaveText(name);
    await expect(page.locator(".note .ML__error")).toHaveCount(0);
    // You start at the top of it, not where the last note was scrolled to.
    await expect(page.locator(".note h1")).toBeInViewport();
  }
  expect(errors).toEqual([]);
});

test("save as template, then use, rename, delete and undo it", async ({ page }) => {
  await openNote(page);
  await keys(page, "My sheet ");
  await openMath(page);
  await keys(page, "v=d/t");
  await press(page, "Enter");

  await run(page, "file.saveAsTemplate");
  const save = page.getByRole("dialog", { name: "Save as Template" });
  await save.getByLabel("Name").fill("Speed");
  await press(page, "Enter");
  await expect(save).toHaveCount(0);

  await page.reload();
  await page.locator(".note").click();
  await run(page, "file.newFromTemplate");
  const dialog = page.getByRole("dialog", { name: "New from Template" });
  await expect(dialog.getByLabel("Find a template")).toBeFocused();
  await page.keyboard.type("speed");
  await expect(dialog.getByRole("option", { name: /^Speed/ })).toHaveCount(1);
  await press(page, "F2");
  await dialog.getByLabel("New name").fill("Rates");
  await press(page, "Enter");
  await dialog.getByLabel("Find a template").fill("rates");
  await expect(dialog.getByRole("option", { name: /^Rates/ })).toHaveCount(1);

  // Esc while renaming only stops renaming.
  await press(page, "F2");
  await press(page, "Escape");
  await expect(dialog).toBeVisible();

  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(dialog.getByRole("option", { name: /^Rates/ })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Undo" }).click();
  await dialog.getByRole("option", { name: /^Rates/ }).click();
  await expect.poll(() => doc(page)).toEqual(["My sheet {v=\\frac{d}{t}}"]);
});

test("a command can be made with the keyboard alone, and shows up in search", async ({ page }) => {
  await openNote(page);
  const section = await yours(page);
  await section.getByRole("button", { name: "New command" }).focus();
  await press(page, "Enter");
  await expect(section.getByLabel("Word to type")).toBeFocused();
  await keys(page, "grav");
  await press(page, "Tab"); // name
  await keys(page, "Gravity");
  await press(page, "Tab"); // the math field
  await keys(page, "F=kx");
  await press(page, "Enter");
  await expect(section.getByRole("button", { name: /^grav.*Gravity/ })).toBeVisible();
  await page.getByLabel("Search math symbols").fill("grav");
  await expect(section.getByRole("button", { name: /^grav/ })).toBeVisible();
});
