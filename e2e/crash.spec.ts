// If horse breaks while drawing, you get a way back instead of an empty window.
import { expect, test } from "@playwright/test";

test("a crash shows a message and a way to start again", async ({ page }) => {
  await page.route("**/src/ui/StatusBar.tsx*", (route) =>
    route.fulfill({ contentType: "text/javascript", body: `export function StatusBar() { throw new Error("test crash"); }` }),
  );
  await page.goto("/");
  await expect(page.getByRole("alertdialog")).toContainText("horse tripped");
  await expect(page.getByRole("alertdialog")).toContainText("test crash");
  await page.unroute("**/src/ui/StatusBar.tsx*");
  await page.getByRole("button", { name: "start again" }).click();
  await expect(page.locator(".note")).toBeVisible();
});
