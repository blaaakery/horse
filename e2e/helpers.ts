// Shared helpers for the end-to-end tests of docs/MATH_INPUT.md.
//
// MathLive reports typed letters a moment after the key (its `input` event is
// asynchronous), so a word like `theta` only becomes θ shortly after the last
// letter. `keys` types a little slower than a person and then waits for that to
// settle, so each test reads like "type this, then check that".
import { expect, type Page } from "@playwright/test";

const KEY_DELAY_MS = 30;
const SETTLE_MS = 200;

/** Open a blank note with the caret in it (Text Mode). */
export async function openNote(page: Page): Promise<void> {
  await page.goto("/");
  await page.locator(".note").click();
  await expect(page.locator(".note")).toBeFocused();
}

/** Type characters one by one, then let the editor catch up. */
export async function keys(page: Page, text: string): Promise<void> {
  await page.keyboard.type(text, { delay: KEY_DELAY_MS });
  await page.waitForTimeout(SETTLE_MS);
}

/** Press one key or shortcut (e.g. "Space", "Tab", "ControlOrMeta+z"), then settle. */
export async function press(page: Page, key: string): Promise<void> {
  await page.keyboard.press(key);
  await page.waitForTimeout(SETTLE_MS);
}

/** "Math Mode" or "Text Mode", read from the status bar. */
export async function mode(page: Page): Promise<string> {
  return (await page.locator(".statusbar__mode").textContent()) === "math" ? "Math Mode" : "Text Mode";
}

/** Show one of the decks in the right column (a new window starts on scratch). */
export async function openDeck(page: Page, name: "Navigator" | "Math" | "Symbols" | "Styles" | "Properties"): Promise<void> {
  const tab = page.getByRole("navigation", { name: "Sidebar decks" }).getByRole("button", { name, exact: true });
  if ((await tab.getAttribute("aria-pressed")) !== "true") await tab.click();
  await expect(page.getByRole("complementary", { name: `${name} deck` })).toBeVisible();
}

/** The LaTeX of the nth math field in the note. */
export async function latex(page: Page, n = 0): Promise<string> {
  return page.locator("math-field").nth(n).evaluate((m) => (m as HTMLElement & { value: string }).value);
}

/**
 * The note as plain text, one entry per block, with each formula shown as
 * {its latex}. A display formula is a block of its own: "[display]{latex}".
 */
export async function doc(page: Page): Promise<string[]> {
  return page.locator(".note").evaluate((note) => {
    const text = (el: Element): string =>
      Array.from(el.childNodes)
        .map((n) => {
          if (n.nodeType === Node.TEXT_NODE) return n.textContent ?? "";
          const e = n as HTMLElement;
          if (e.classList.contains("math-inline")) {
            return "{" + (e.querySelector("math-field") as HTMLElement & { value: string }).value + "}";
          }
          return e.tagName === "BR" ? "" : text(e);
        })
        .join("");
    return Array.from(note.children).map((b) => {
      if (b.classList.contains("math-display")) {
        return "[display]{" + (b.querySelector("math-field") as HTMLElement & { value: string }).value + "}";
      }
      return text(b);
    });
  });
}

/** Is the suggestion list on screen? */
export async function listOpen(page: Page): Promise<boolean> {
  return page.locator(".suggestions").isVisible();
}

/** Type `$` and wait until the new inline field has the keyboard. */
export async function openMath(page: Page): Promise<void> {
  await page.keyboard.type("$");
  await expect(page.locator(".math-inline math-field:focus")).toHaveCount(1);
  await page.waitForTimeout(SETTLE_MS);
}

/** Type `$$` on an empty line and wait for the display field to have the keyboard. */
export async function openDisplay(page: Page): Promise<void> {
  await page.keyboard.type("$");
  await expect(page.locator(".math-inline math-field:focus")).toHaveCount(1);
  await page.keyboard.type("$");
  await expect(page.locator(".math-display math-field:focus")).toHaveCount(1);
  await page.waitForTimeout(SETTLE_MS);
}
