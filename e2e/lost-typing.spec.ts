// Nothing you type may disappear, however fast you type it and wherever you are.
import { expect, test, type Page } from "@playwright/test";
import { doc, keys, latex, openNote, press } from "./helpers";

const settle = (page: Page) => page.waitForTimeout(500);

for (const delay of [0, 15, 40, 80]) {
  test(`letters typed right after $$ all arrive (${delay} ms a key)`, async ({ page }) => {
    await openNote(page);
    await page.keyboard.type("$$abcdefgh", { delay });
    await settle(page);
    expect((await doc(page))[0]).toBe("[display]{abcdefgh}");
  });

  test(`Return while a formula is opening starts the next line (${delay} ms a key)`, async ({ page }) => {
    await openNote(page);
    await page.evaluate(() => window.__horseAction?.("mathLock" as never));
    await settle(page);
    for (const [i, line] of ["x=1", "y=2", "z=3"].entries()) {
      if (i > 0) await page.keyboard.press("Enter");
      await page.keyboard.type(line, { delay });
    }
    await settle(page);
    expect((await doc(page)).slice(0, 3)).toEqual(["[display]{x=1}", "[display]{y=2}", "[display]{z=3}"]);
  });
}

test("$ then Return, typed at once: the text after it goes on the page", async ({ page }) => {
  await openNote(page);
  await page.keyboard.type("so $x", { delay: 0 });
  await page.keyboard.press("Enter");
  await page.keyboard.type("yes", { delay: 0 });
  await settle(page);
  expect((await doc(page)).join("|")).toContain("so {x}");
  expect((await doc(page)).join("|")).toContain("yes");
});

for (const [name, start] of [["bulleted", "- "], ["numbered", "1. "], ["checklist", "[ ] "]] as const) {
  test(`$$ in a ${name} list opens a formula that gets what you type`, async ({ page }) => {
    await openNote(page);
    await keys(page, `${start}first`);
    await press(page, "Enter");
    await page.keyboard.type("$$F=mg", { delay: 40 });
    await settle(page);
    const formula = page.locator(".note li .math-display math-field");
    await expect(formula).toBeFocused();
    await expect(page.locator(".note li")).toHaveCount(2);
    expect(await latex(page)).toBe("F=mg");
    await press(page, "Enter");
    await keys(page, "and more");
    await expect(page.locator(".note li").nth(1)).toContainText("and more");
  });
}

test("Insert ▸ Display Formula on an empty bullet, and leaving it empty", async ({ page }) => {
  await openNote(page);
  await keys(page, "- first");
  await press(page, "Enter");
  await page.evaluate(() => {
    (document.querySelector(".note") as HTMLElement & { editor: { commands: { insertDisplayMath(): boolean } } }).editor.commands.insertDisplayMath();
  });
  await expect(page.locator(".note li .math-display math-field")).toBeFocused();
  await press(page, "Escape"); // empty: it goes away, and you're back on the bullet
  await expect(page.locator(".math-display")).toHaveCount(0);
  await keys(page, "second");
  await expect(page.locator(".note li").nth(1)).toHaveText("second");
  await expect(page.locator(".note li").nth(1).locator("p")).toHaveCount(1);
});

test("⌘A then an arrow drops the selection, in a note that starts with a formula", async ({ page }) => {
  await openNote(page);
  await page.keyboard.type("$$E", { delay: 40 });
  await settle(page);
  await press(page, "Enter");
  await keys(page, "some text");
  await press(page, "ControlOrMeta+a");
  await press(page, "ArrowRight");
  await keys(page, "z");
  expect(await doc(page)).toEqual(["[display]{E}", "some textz"]);
  await press(page, "ControlOrMeta+a");
  await press(page, "ArrowLeft");
  await keys(page, "y");
  expect(await doc(page)).toEqual(["[display]{yE}", "some textz"]);
});

test("after Replace All the keyboard still works: ⌘Z undoes it and Esc closes the bar", async ({ page }) => {
  await openNote(page);
  await keys(page, "a cat and a cat");
  await page.evaluate(() => window.__horseRun?.("edit.find" as never));
  const bar = page.getByRole("search", { name: "Find and replace" });
  await bar.getByLabel("Find", { exact: true }).fill("cat");
  await bar.getByLabel("Replace with").fill("dog");
  await bar.getByRole("button", { name: "Replace All" }).click();
  await expect(page.locator(".note")).toHaveText("a dog and a dog");
  await expect(bar.getByLabel("Find", { exact: true })).toBeFocused();
  await press(page, "ControlOrMeta+z");
  await expect(page.locator(".note")).toHaveText("a cat and a cat");
  await press(page, "Escape");
  await expect(bar).toHaveCount(0);
});

test("a sentence with a formula in it, pasted into a formula, isn't LaTeX source", async ({ page }) => {
  await openNote(page);
  await page.keyboard.type("$$x=", { delay: 40 });
  await settle(page);
  await page.locator(".math-display math-field").evaluate((mf) => {
    const data = new DataTransfer();
    data.setData("text/plain", "speed $v=\\frac{d}{t}$");
    mf.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await settle(page);
  expect((await doc(page))[0]).toBe("[display]{x=\\text{speed }v=\\frac{d}{t}}");
});

test("⌘⇧N right after a letter keeps the letter", async ({ page }) => {
  await openNote(page);
  await page.keyboard.type("$$x", { delay: 40 });
  await settle(page);
  // In one go, the way they arrive when the app is busy: the letter is in the
  // field, but not saved yet, when the number changes.
  await page.locator(".math-display math-field").evaluate((mf) => {
    (mf as HTMLElement & { executeCommand(c: [string, string]): void }).executeCommand(["typedText", "y"]);
    (mf.closest(".note") as HTMLElement & { editor: { commands: { toggleEquationNumber(): boolean } } }).editor.commands.toggleEquationNumber();
  });
  await settle(page);
  expect((await doc(page))[0]).toBe("[display]{xy}");
  await expect(page.locator(".math-display[data-eq-number]")).toHaveCount(1);
});
