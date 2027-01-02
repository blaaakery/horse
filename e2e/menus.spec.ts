// The menu bar's commands. In a plain browser there's no native menu, so the
// tests run each command the way the menu would (window.__horseRun).
import { expect, test, type Page } from "@playwright/test";
import { doc, keys, mode, openMath, openNote, press } from "./helpers";

const menu = (page: Page, id: string) => page.evaluate((cmd) => window.__horseRun?.(cmd as never), id);

test("Find & Replace highlights matches, steps through them and replaces", async ({ page }) => {
  await openNote(page);
  await keys(page, "orbit one, orbit two, orbit three");
  await menu(page, "edit.find");
  await page.getByLabel("Find", { exact: true }).fill("orbit");
  await expect(page.locator(".find-match")).toHaveCount(3);
  await expect(page.getByText("1 of 3")).toBeVisible();
  await page.getByRole("button", { name: "Next match" }).click();
  await expect(page.getByText("2 of 3")).toBeVisible();
  await page.getByLabel("Replace with").fill("moon");
  await page.getByRole("button", { name: "Replace All" }).click();
  await expect(page.locator(".note")).toHaveText("moon one, moon two, moon three");
  await press(page, "Escape");
  await expect(page.getByRole("search")).toHaveCount(0);
  await expect(page.locator(".find-match")).toHaveCount(0);
});

test("Insert ▸ Display Formula puts a formula on its own line, in Math Mode", async ({ page }) => {
  await openNote(page);
  await keys(page, "Energy:");
  await page.evaluate(() => window.__horseAction?.("displayFormula"));
  await expect.poll(() => mode(page)).toBe("Math Mode");
  await keys(page, "E=mc2");
  await press(page, "Enter");
  await expect(page.locator(".note .math-display")).toHaveCount(1);
  expect((await doc(page))[0]).toBe("Energy:");
});

test("the Table menu adds and deletes rows", async ({ page }) => {
  await openNote(page);
  await menu(page, "insert.table");
  await page.getByRole("button", { name: "Insert" }).click();
  await expect(page.locator(".note table tr")).toHaveCount(3);
  await page.evaluate(() => window.__horseAction?.("tableRowBelow"));
  await expect(page.locator(".note table tr")).toHaveCount(4);
  await page.evaluate(() => window.__horseAction?.("tableDelete"));
  await expect(page.locator(".note table")).toHaveCount(0);
});

test("Settings, Word Count and Keyboard Shortcuts open and close", async ({ page }) => {
  await openNote(page);
  await keys(page, "three little words");
  await menu(page, "tools.wordCount");
  const count = page.getByRole("dialog", { name: "Word and Character Count" });
  await expect(count.getByRole("row", { name: /Words\s+3/ })).toBeVisible();
  await press(page, "Escape");
  await expect(count).toHaveCount(0);

  await menu(page, "app.settings");
  await expect(page.getByRole("dialog", { name: "Settings" }).getByLabel("Appearance")).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();

  await menu(page, "help.shortcuts");
  await expect(page.getByRole("dialog", { name: "Keyboard Shortcuts" }).getByText(process.platform === "darwin" ? "⌘F" : "Ctrl+F", { exact: true })).toBeVisible();
});

test("Zoom changes the page size and shows in the status bar", async ({ page }) => {
  await openNote(page);
  await menu(page, "view.zoomIn");
  await expect(page.getByLabel("Zoom", { exact: true })).toHaveText("110%");
  await menu(page, "view.zoomReset");
  await expect(page.getByLabel("Zoom", { exact: true })).toHaveText("100%");
});

test("Formatting Marks shows ¶ at the end of paragraphs", async ({ page }) => {
  await openNote(page);
  await keys(page, "hi");
  await menu(page, "view.formattingMarks");
  await expect(page.locator(".app")).toHaveClass(/app--marks/);
  const mark = await page.locator(".note p").first().evaluate((p) => getComputedStyle(p, "::after").content);
  expect(mark).toBe('"¶"');
});

test("Hyperlink links the selection; Comment attaches a note", async ({ page }) => {
  await openNote(page);
  await keys(page, "wiki");
  await press(page, "ControlOrMeta+a");
  await menu(page, "insert.hyperlink");
  await page.getByLabel("Address").fill("en.wikipedia.org");
  await press(page, "Enter");
  await expect(page.locator(".note a")).toHaveAttribute("href", "https://en.wikipedia.org");

  await press(page, "ControlOrMeta+a");
  await menu(page, "insert.comment");
  await page.getByRole("textbox", { name: "Comment" }).fill("check this");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.locator(".note .comment")).toHaveAttribute("title", "check this");
});

test("Insert ▸ Table… makes a table; Special Character types a character", async ({ page }) => {
  await openNote(page);
  await menu(page, "insert.table");
  await page.getByLabel("Columns").fill("2");
  await page.getByLabel("Rows").fill("2");
  await page.getByRole("button", { name: "Insert" }).click();
  await expect(page.locator(".note table tr")).toHaveCount(2);
  await expect(page.locator(".note table th")).toHaveCount(2);

  await menu(page, "insert.specialCharacter");
  await page.getByRole("button", { name: "Ω", exact: true }).click();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.locator(".note th").first()).toHaveText("Ω");
});

test("Copy as LaTeX copies the formula you're in", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openNote(page);
  await openMath(page);
  await keys(page, "x^2");
  await menu(page, "math.copyLatex");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("x^2");
  expect(await doc(page)).toEqual(["{x^2}"]);
});

test("Copy as LaTeX outside a formula says what to do", async ({ page }) => {
  await openNote(page);
  await menu(page, "math.copyLatex");
  await expect(page.getByText("Put the cursor in a formula")).toBeVisible();
});

test("after a dialog closes, typing goes straight into the page", async ({ page }) => {
  await openNote(page);
  await keys(page, "word");
  await menu(page, "tools.wordCount");
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.locator(".note")).toBeFocused();
  await keys(page, "s");
  await expect(page.locator(".note")).toHaveText("words");
});

test("Help shows the third-party notices, and its web pages open outside horse", async ({ page }) => {
  await page.addInitScript(() => {
    window.open = (url) => {
      document.documentElement.dataset.opened = String(url);
      return null;
    };
  });
  await openNote(page);
  await menu(page, "help.notices");
  const notices = page.getByLabel("Third-party notices", { exact: true });
  await expect(notices).toContainText("SIL OPEN FONT LICENSE");
  await expect(notices).toContainText("mathlive");
  await press(page, "Escape");
  await expect(notices).toHaveCount(0);
  await menu(page, "help.newVersions");
  await expect(page.locator("html")).toHaveAttribute("data-opened", "https://github.com/blaaakery/horse/releases");
  await menu(page, "help.report");
  await expect(page.locator("html")).toHaveAttribute("data-opened", "https://github.com/blaaakery/horse/issues");
});
