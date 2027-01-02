// What's different on Windows: Ctrl instead of ⌘, and the page itself listens
// for the menu's shortcuts (src/app/useMenuKeys.ts). The browser only pretends
// to be on Windows here; scripts/windows-check.mjs tries the real app.
import { expect, test, type Page } from "@playwright/test";
import { doc, keys, latex, mode, openNote, press } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "platform", { get: () => "Win32" }));
});

const barn = (page: Page) => page.locator(".start");

test("Ctrl runs menu commands, and help names the keys that way", async ({ page }) => {
  await openNote(page);
  await press(page, "Control+f");
  await expect(page.getByRole("search")).toBeVisible();
  await press(page, "Escape");
  await press(page, "Control+Equal");
  await expect(page.getByLabel("Zoom", { exact: true })).toHaveText("110%");
  await press(page, "Control+Comma");
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
  await press(page, "Escape");
  await page.evaluate(() => window.__horseRun?.("help.shortcuts" as never));
  const list = page.getByRole("dialog", { name: "Keyboard Shortcuts" });
  await expect(list.getByText("Ctrl+F", { exact: true })).toBeVisible();
  await expect(list.getByText("F11", { exact: true })).toBeVisible();
  expect(await list.textContent()).not.toMatch(/[⌘⌥⇧⌃]/);
});

test("Ctrl+B is bold once, and Ctrl+Z and Ctrl+Y undo and redo once", async ({ page }) => {
  await openNote(page);
  await press(page, "Control+b");
  await keys(page, "bold");
  await expect(page.locator(".note strong")).toHaveText("bold");
  await press(page, "Control+b");
  await page.waitForTimeout(600); // a new undo step
  await keys(page, " plain");
  await press(page, "Control+z");
  expect(await doc(page)).toEqual(["bold"]);
  await press(page, "Control+y");
  expect(await doc(page)).toEqual(["bold plain"]);
});

test("the math keys work with Ctrl", async ({ page }) => {
  await openNote(page);
  await press(page, "Control+m");
  await expect.poll(() => mode(page)).toBe("Math Mode");
  await keys(page, "x2");
  await press(page, "Control+Shift+n");
  expect(await latex(page)).toBe("x^2");
  await press(page, "Control+m");
  await expect.poll(() => mode(page)).toBe("Text Mode");
});

test("Ctrl+Z and Ctrl+Y work inside a formula", async ({ page }) => {
  await openNote(page);
  await press(page, "Control+m");
  await keys(page, "a+b");
  const typed = await latex(page);
  await press(page, "Control+z");
  expect(await latex(page)).not.toBe(typed);
  await press(page, "Control+y");
  expect(await latex(page)).toBe(typed);
  await expect.poll(() => mode(page)).toBe("Math Mode");
});

test("undo in a text box stays in the box", async ({ page }) => {
  await openNote(page);
  await keys(page, "note");
  await press(page, "Control+f");
  const find = page.getByLabel("Find", { exact: true });
  await find.pressSequentially("abc");
  await press(page, "Control+z");
  await expect(find).toBeFocused();
  expect(await doc(page)).toEqual(["note"]);
});

test("Delete moves a horse to the Recycle Bin", async ({ page }) => {
  await page.goto("/?demo");
  await expect(page.locator(".app")).toBeVisible();
  if (!(await barn(page).isVisible())) await press(page, "Control+Shift+o");
  await expect(barn(page).getByText("109 horses")).toBeVisible();
  const questions: string[] = [];
  page.on("dialog", (d) => {
    questions.push(d.message());
    void d.accept();
  });
  await barn(page).locator(".card", { hasText: "Scratch ideas" }).click();
  await page.keyboard.press("Delete");
  await expect(barn(page).getByText("108 horses")).toBeVisible();
  expect(questions[0]).toContain("moves to the recycle bin");
});

test("right-click keeps the web view's own menu away, except where there's text", async ({ page }) => {
  await openNote(page);
  const prevented = (selector: string) =>
    page.locator(selector).first().evaluate((el) => !el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })));
  expect(await prevented(".statusbar")).toBe(true);
  expect(await prevented(".note p")).toBe(false);
});
