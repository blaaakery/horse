// Milestone 3, step 5: the Start Center. In a plain browser there's no disk, so
// these cover the screen itself; the grid of real notes is checked in the app.
import { expect, test } from "@playwright/test";

test("the page opens straight to the note, with no Start Center", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".note")).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Start Center" })).toHaveCount(0);
});

test("?start shows the Start Center with an empty list", async ({ page }) => {
  await page.goto("/?start");
  const start = page.getByRole("dialog", { name: "Start Center" });
  await expect(start).toBeVisible();
  await expect(start.getByText("No recent notes yet")).toBeVisible();
  await expect(start.getByRole("button", { name: "Open File" })).toBeVisible();
  await expect(start.getByRole("button", { name: "Recent Documents" })).toBeVisible();
});

test("Esc goes back to the note", async ({ page }) => {
  await page.goto("/?start");
  await expect(page.getByRole("dialog", { name: "Start Center" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Start Center" })).toHaveCount(0);
  await expect(page.locator(".note")).toBeVisible();
});

test("Notes Document starts a blank note and closes the Start Center", async ({ page }) => {
  await page.goto("/?start");
  await page.getByRole("button", { name: "Notes Document" }).click();
  await expect(page.getByRole("dialog", { name: "Start Center" })).toHaveCount(0);
  await expect(page).toHaveTitle("Untitled — noted");
});

test("the search box filters, and says so when nothing matches", async ({ page }) => {
  await page.goto("/?start");
  await page.getByLabel("Search notes").fill("zzz");
  await expect(page.getByText("No notes match your search.")).toBeVisible();
});

test("a notebook name is checked before anything is made", async ({ page }) => {
  await page.goto("/?start");
  await page.getByRole("button", { name: "Notebook" }).click();
  await page.getByLabel("Notebook name").fill("a/b");
  await page.keyboard.press("Enter");
  await expect(page.getByText("can't contain")).toBeVisible();
  // Esc closes just the name box, not the whole Start Center.
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Notebook name")).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Start Center" })).toBeVisible();
});

test("keys typed while it's open don't reach the note underneath", async ({ page }) => {
  await page.goto("/?start");
  await expect(page.getByRole("dialog", { name: "Start Center" })).toBeVisible();
  await page.keyboard.type("hello");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(page.locator(".note")).toHaveText("");
  await expect(page).toHaveTitle("Untitled — noted"); // no unsaved dot
});

test("closing it puts the cursor in the page, so you can type straight away", async ({ page }) => {
  await page.goto("/?start");
  await expect(page.getByRole("dialog", { name: "Start Center" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".note")).toBeFocused();
  await page.keyboard.type("ready");
  await expect(page.locator(".note")).toHaveText("ready");
});
