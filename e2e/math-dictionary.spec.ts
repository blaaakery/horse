// The Math deck's dictionary: every code you can type, and click-to-insert.
import { expect, test } from "@playwright/test";
import { doc, keys, mode, openMath, openNote, press } from "./helpers";

test("the Math deck lists symbols with their codes, and search narrows it", async ({ page }) => {
  await openNote(page);
  await page.getByRole("navigation", { name: "Sidebar decks" }).getByRole("button", { name: "Math" }).click();
  const deck = page.getByRole("complementary", { name: "Math deck" });
  await expect(deck.getByRole("region", { name: "Structures" })).toBeVisible();
  await expect(deck.getByRole("button", { name: /\bint\b.*Integral/ })).toBeVisible();
  await deck.getByLabel("Search math symbols").fill("union");
  await expect(deck.getByRole("button")).toHaveCount(1);
  await expect(deck.getByRole("button", { name: /cup/ })).toBeVisible();
  // Codes keep their case even though the app's text is lowercase.
  await deck.getByLabel("Search math symbols").fill("Gamma");
  await expect(deck.locator(".dict__code", { hasText: /^Gamma$/ })).toHaveCSS("text-transform", "none");
});

test("clicking a symbol in Text Mode starts a formula with it, and Math Mode stays on", async ({ page }) => {
  await openNote(page);
  await page.getByRole("navigation", { name: "Sidebar decks" }).getByRole("button", { name: "Math" }).click();
  await page.getByRole("complementary", { name: "Math deck" }).getByRole("button", { name: /forall/ }).click();
  await expect.poll(() => mode(page)).toBe("Math Mode");
  await keys(page, "x");
  await press(page, "Enter");
  expect(await doc(page)).toEqual(["{\\forall x}"]);
});

test("clicking a structure inside a formula inserts it at the caret, with slots", async ({ page }) => {
  await openNote(page);
  await openMath(page);
  await keys(page, "y=");
  await page.getByRole("navigation", { name: "Sidebar decks" }).getByRole("button", { name: "Math" }).click();
  await page.getByRole("complementary", { name: "Math deck" }).getByRole("button", { name: /\bsqrt\b.*square root/i }).click();
  await keys(page, "2");
  await press(page, "Space"); // leave the root's slot
  await press(page, "Enter");
  expect(await doc(page)).toEqual(["{y=\\sqrt2}"]); // MathLive writes √2 as \sqrt2
});
