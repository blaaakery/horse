// Milestone 5: focus mode (View ▸ Full Screen) and .tex export.
import { expect, test, type Page } from "@playwright/test";
import { keys, mode, openMath, openNote, press } from "./helpers";

const menu = (page: Page, id: string) => page.evaluate((cmd) => window.__horseRun?.(cmd as never), id);
const bar = (page: Page) => page.getByRole("toolbar", { name: "Full Screen" });

test("Full Screen shows only the page and the small toolbar; Esc brings everything back", async ({ page }) => {
  await openNote(page);
  await menu(page, "view.fullScreen");
  await expect(bar(page)).toBeVisible();
  await expect(page.getByRole("toolbar", { name: "Formatting" })).toBeHidden();
  await expect(page.locator(".sidebar")).toBeHidden();
  await expect(page.locator(".statusbar")).toBeHidden();
  await expect(page.locator(".note")).toBeFocused();

  await press(page, "Escape");
  await expect(bar(page)).toHaveCount(0);
  await expect(page.getByRole("toolbar", { name: "Formatting" })).toBeVisible();
});

test("the session word count counts only what you write in focus mode", async ({ page }) => {
  await openNote(page);
  await keys(page, "already here ");
  await menu(page, "view.fullScreen");
  await expect(bar(page).getByText("0 words this session")).toBeVisible();
  await page.locator(".note").focus();
  await keys(page, "one two three");
  await expect(bar(page).getByText("3 words this session")).toBeVisible();
});

test("Esc in a formula leaves the formula first; the next Esc leaves focus mode", async ({ page }) => {
  await openNote(page);
  await menu(page, "view.fullScreen");
  await page.locator(".note").focus();
  await openMath(page);
  await keys(page, "x");
  await press(page, "Escape");
  expect(await page.locator('.focusbar [aria-pressed="true"]').count()).toBe(0); // Math Mode off
  await expect(bar(page)).toBeVisible();
  await press(page, "Escape");
  await expect(bar(page)).toHaveCount(0);
  expect(await mode(page)).toBe("Text Mode");
});

test("the timer counts down from the length you pick, and can be stopped", async ({ page }) => {
  await openNote(page);
  await menu(page, "view.fullScreen");
  await bar(page).getByRole("button", { name: "Timer" }).click();
  await page.getByRole("menuitem", { name: "25 min" }).click();
  await expect(bar(page).getByRole("button", { name: /^2[45]:\d\d left/ })).toBeVisible();
  await bar(page).getByRole("button", { name: /left/ }).click();
  await expect(bar(page).getByRole("button", { name: "Timer" })).toBeVisible();
});

test("earlier paragraphs are dimmed in focus mode, and the switch turns it off", async ({ page }) => {
  await openNote(page);
  await keys(page, "first");
  await press(page, "Enter");
  await keys(page, "second");
  await menu(page, "view.fullScreen");
  const first = page.locator(".note p").first();
  await expect(first).toHaveClass(/is-earlier/);
  await expect(first).toHaveCSS("opacity", "0.45");
  await bar(page).getByLabel("dim earlier").uncheck();
  await expect(first).toHaveCSS("opacity", "1");
});

test("Export as LaTeX downloads a .tex file with the note in it", async ({ page }) => {
  await openNote(page);
  await keys(page, "Energy ");
  await openMath(page);
  await keys(page, "E=mc2");
  await press(page, "Enter");
  const download = page.waitForEvent("download");
  await menu(page, "file.exportLatex");
  const file = await download;
  expect(file.suggestedFilename()).toBe("Untitled.tex");
  const text = await new Promise<string>((resolve) => {
    void file.createReadStream().then((s) => {
      let out = "";
      s.on("data", (c: Buffer) => (out += c.toString()));
      s.on("end", () => resolve(out));
    });
  });
  expect(text).toContain("Energy $E=mc^2$");
  expect(text).toContain("\\begin{document}");
});

test("Tools ▸ Focus Timer… can be used from the keyboard, and nothing lands in the note", async ({ page }) => {
  await openNote(page);
  await keys(page, "abc");
  await page.evaluate(() => window.__horseRun!("tools.focusTimer"));
  await expect(page.getByRole("menuitem", { name: "10 min" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: /left\. Stop the timer/ })).toBeVisible();
  await keys(page, "def");
  await expect(page.locator(".note")).toHaveText("abcdef");
});
