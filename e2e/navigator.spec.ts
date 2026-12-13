// Milestone 4: the Navigator deck lists headings and equations; clicking jumps there.
import { expect, test } from "@playwright/test";
import { keys, openMath, openNote, press } from "./helpers";

test("the Navigator lists headings and equations, and a click jumps to one", async ({ page }) => {
  await openNote(page);
  await press(page, "Meta+1"); // Heading 1 (⌘1; Ctrl+1 elsewhere)
  await keys(page, "Orbital Mechanics");
  await press(page, "Enter");
  await keys(page, "Kepler ");
  await openMath(page);
  await keys(page, "T^2");
  await press(page, "Space");

  await page.getByRole("button", { name: "Navigator" }).click();
  const tree = page.getByRole("tree", { name: "Document contents" });
  await expect(tree.getByRole("treeitem", { name: "Orbital Mechanics" })).toBeVisible();
  await expect(tree.getByRole("treeitem", { name: /Equations/ })).toContainText("1");
  await expect(tree.locator(".formula")).toHaveCount(1);

  // Clicking the heading puts the caret in it, and the page keeps the keyboard.
  await tree.getByRole("treeitem", { name: "Orbital Mechanics" }).click();
  await expect(page.locator(".note")).toBeFocused();
  await expect(tree.getByRole("treeitem", { name: "Orbital Mechanics" })).toHaveAttribute("aria-selected", "true");
});

test("an empty note says what each list is for, and a category can be folded", async ({ page }) => {
  await openNote(page);
  await page.getByRole("button", { name: "Navigator" }).click();
  await expect(page.getByText("No headings yet")).toBeVisible();
  await expect(page.getByText("No equations yet")).toBeVisible();
  await page.getByRole("treeitem", { name: /Headings/ }).click();
  await expect(page.getByText("No headings yet")).toHaveCount(0);
  await expect(page.getByText("No equations yet")).toBeVisible();
});

test("the find box narrows the list, and the arrows step through equations", async ({ page }) => {
  await openNote(page);
  await openMath(page);
  await keys(page, "x^2");
  await press(page, "Space");
  await keys(page, " and ");
  await openMath(page);
  await keys(page, "GM");
  await press(page, "Space");
  await page.getByRole("button", { name: "Navigator" }).click();
  const tree = page.getByRole("tree", { name: "Document contents" });
  await expect(tree.locator(".formula")).toHaveCount(2);

  await page.getByLabel("Find in navigator").fill("gm");
  await expect(tree.locator(".formula")).toHaveCount(1);
  await page.getByLabel("Find in navigator").fill("zzz");
  await expect(page.getByText("No equations match.")).toBeVisible();

  // The caret is after both equations: Previous reaches the last one, then the first; Next goes back.
  await page.getByLabel("Find in navigator").fill("");
  const selected = tree.getByRole("treeitem", { selected: true });
  const prev = page.getByRole("button", { name: "Previous Equation" });
  const next = page.getByRole("button", { name: "Next Equation" });
  await expect(next).toBeDisabled();
  await prev.click();
  await expect(selected).toContainText("GM");
  await prev.click();
  await expect(selected).not.toContainText("GM");
  await expect(prev).toBeDisabled();
  await next.click();
  await expect(selected).toContainText("GM");
  await expect(next).toBeDisabled();
});
