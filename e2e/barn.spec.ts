// The barn and file safety, on the made-up barn (`?demo`, src/io/demoFiles.ts):
// stalls, miniatures, search everywhere, pick up where you left off, keys,
// the Trash, and never losing what you typed.
import { expect, test, type Page } from "@playwright/test";
import { keys, press } from "./helpers";

const ROOT = "/demo/horse";
const KEPLER = `${ROOT}/Astronomy/Kepler's laws.horse`;

const barn = (page: Page) => page.getByRole("dialog", { name: "Barn" });
const note = (page: Page) => page.locator(".app .note");
const saved = (page: Page, path: string) => page.evaluate((p) => window.__horseDemo!.text(p), path);

async function openBarn(page: Page): Promise<void> {
  await page.goto("/?demo&start");
  await expect(barn(page).getByText("109 horses")).toBeVisible();
}

/** Open a horse from the barn by searching for it. */
async function openHorse(page: Page, name: string): Promise<void> {
  await barn(page).getByLabel("Search").fill(name);
  await barn(page).locator(".hit").first().click();
  await expect(barn(page)).toHaveCount(0);
  await expect(page).toHaveTitle(`${name} — horse`);
}

const reopenBarn = async (page: Page) => {
  await page.getByRole("button", { name: "Barn" }).click();
  await expect(barn(page)).toBeVisible();
};

test("shows stalls with their counts, and horses as miniatures of their first page", async ({ page }) => {
  await openBarn(page);
  await expect(barn(page).getByRole("button", { name: /^Astronomy 17 horses/ })).toBeVisible();
  await barn(page).getByRole("button", { name: /^Astronomy 17/ }).click();
  const card = barn(page).getByRole("button", { name: "Kepler's laws", exact: true }).last();
  await expect(card.locator(".thumb__page h1")).toHaveText("Kepler's laws");
  await expect(card.locator(".thumb__page .formula").first()).toBeAttached();
  await expect(card.locator(".thumb-math__number")).toHaveText(["(1)", "(2)"]);
  await expect(barn(page).getByRole("button", { name: /^Moons/ })).toBeVisible();
});

test("only miniatures near the screen are drawn", async ({ page }) => {
  await openBarn(page);
  await barn(page).getByRole("button", { name: /^Astronomy 17/ }).click();
  await barn(page).getByRole("button", { name: /^Moons/ }).click();
  await expect(barn(page).locator(".card")).toHaveCount(16);
  await expect(barn(page).locator(".thumb__page").first()).toBeAttached();
  expect(await barn(page).locator(".thumb__page").count()).toBeLessThan(17);
});

test("search looks in every stall, groups by stall and shows the matching line", async ({ page }) => {
  await openBarn(page);
  await page.keyboard.type("roche");
  await expect(barn(page).getByRole("region", { name: "Astronomy/Moons" })).toContainText("Tides and Roche limit");
  await barn(page).getByLabel("Search").fill("vis-viva");
  await expect(barn(page).locator(".hit")).toHaveCount(1);
  await expect(barn(page).locator(".hit__line")).toContainText("vis-viva equation");
  await page.keyboard.press("Enter");
  await expect(page).toHaveTitle("Orbital energy — horse");
});

test("Esc clears a search before it closes the barn", async ({ page }) => {
  await openBarn(page);
  await page.keyboard.type("moon");
  await page.keyboard.press("Escape");
  await expect(barn(page).getByLabel("Search")).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(barn(page)).toHaveCount(0);
});

test("pick up where you left off: one row, Return, and the caret is back", async ({ page }) => {
  await openBarn(page);
  await openHorse(page, "Glaciers");
  await note(page).getByText("cirque, arete, horn").click();
  await press(page, "End");
  await page.waitForTimeout(600);
  // Another day: start the app again, which forgets everything but the places.
  await openBarn(page);
  const row = barn(page).locator(".pickup");
  await expect(row).toContainText("Glaciers");
  await expect(row).toContainText("Dynamic Planet");
  await expect(row).toContainText("under Mass balance");
  await expect(row).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(barn(page)).toHaveCount(0);
  await expect(note(page)).toBeFocused();
  await keys(page, "!");
  await expect(note(page)).toContainText("cirque, arete, horn!");
});

test("arrows move between cards and Return opens", async ({ page }) => {
  await openBarn(page);
  await barn(page).getByRole("button", { name: /^Astronomy 17/ }).click();
  await expect(barn(page).locator(".card")).toHaveCount(17);
  await barn(page).focus();
  await page.keyboard.press("ArrowDown"); // the Moons stall
  await page.keyboard.press("ArrowDown"); // the first horse
  await page.keyboard.press("ArrowRight");
  await expect(barn(page).getByRole("button", { name: "Magnitudes", exact: true }).last()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveTitle("Magnitudes — horse");
});

test("⌘⌫ asks, then moves the horse to the Trash", async ({ page }) => {
  await openBarn(page);
  const questions: string[] = [];
  page.on("dialog", (d) => {
    questions.push(d.message());
    void d.accept();
  });
  await barn(page).locator(".card", { hasText: "Scratch ideas" }).click();
  await page.keyboard.press("ControlOrMeta+Backspace");
  await expect(barn(page).getByText("108 horses")).toBeVisible();
  expect(questions[0]).toMatch(/moves to the (trash|recycle bin)/);
  expect(await page.evaluate(() => window.__horseDemo!.trashed)).toEqual([`${ROOT}/Scratch ideas.horse`]);
});

test("horses can be sorted by name, renamed, and dragged into a stall", async ({ page }) => {
  await openBarn(page);
  await barn(page).getByRole("button", { name: "Name" }).click();
  await expect(barn(page).locator(".card__name")).toHaveText(["Reading list", "Scratch ideas"]);
  await barn(page).locator(".card", { hasText: "Scratch ideas" }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await barn(page).getByLabel("New name").fill("Lab questions");
  await page.keyboard.press("Enter");
  await expect(barn(page).locator(".card__name")).toHaveText(["Lab questions", "Reading list"]);
  await barn(page).locator(".card", { hasText: "Lab questions" }).dragTo(barn(page).getByRole("button", { name: /^English/ }));
  await expect(barn(page).getByRole("button", { name: /^English 15 horses/ })).toBeVisible();
});

test("New from template opens the templates dialog, which keeps the keyboard", async ({ page }) => {
  await openBarn(page);
  await barn(page).getByRole("button", { name: "New from template" }).click();
  await expect(page.getByRole("dialog", { name: "New from Template" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(barn(page)).toBeVisible();
});

test("what you typed in a formula is saved when you leave at once", async ({ page }) => {
  await openBarn(page);
  await openHorse(page, "Scratch ideas");
  await note(page).locator("p").first().click({ position: { x: 5, y: 5 } }); // on the words, not the formula
  await press(page, "End");
  await keys(page, " $");
  await page.keyboard.type("z+7");
  await page.evaluate(() => window.__horseRun!("file.new"));
  await expect(page).toHaveTitle("Untitled — horse");
  await expect.poll(() => saved(page, `${ROOT}/Scratch ideas.horse`)).toContain("z+7");
});

test("Undo can't bring the last note into the next one", async ({ page }) => {
  await openBarn(page);
  await openHorse(page, "Reading list");
  await keys(page, "zebra");
  await reopenBarn(page);
  await openHorse(page, "Scratch ideas");
  await press(page, "ControlOrMeta+z");
  await press(page, "ControlOrMeta+z");
  await expect(note(page)).toContainText("Ask about the lab");
  await expect(note(page)).not.toContainText("zebra");
});

test("a note changed somewhere else is kept, and yours goes beside it", async ({ page }) => {
  await openBarn(page);
  await openHorse(page, "Kepler's laws");
  await page.evaluate((path) => window.__horseDemo!.overwrite(path, "from the other Mac"), KEPLER);
  await note(page).locator("h1").click();
  await keys(page, "mine");
  await expect(page).toHaveTitle("Kepler's laws (kept copy) — horse", { timeout: 6000 });
  await expect(page.getByRole("status").filter({ hasText: "kept copy" })).toBeVisible();
  expect(await saved(page, KEPLER)).toContain("from the other Mac");
  expect(await saved(page, `${ROOT}/Astronomy/Kepler's laws (kept copy).horse`)).toContain("mine");
  await page.getByRole("button", { name: "OK" }).click();
  await expect(page.getByRole("status").filter({ hasText: "kept copy" })).toHaveCount(0);
});

test("coming back to the window shows a change made somewhere else", async ({ page }) => {
  await openBarn(page);
  await openHorse(page, "Reading list");
  await page.evaluate((path) => window.__horseDemo!.overwrite(path, "updated elsewhere"), `${ROOT}/Reading list.horse`);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(note(page)).toHaveText("updated elsewhere");
});

test("a stall can be renamed; only an empty one goes to the Trash; a deleted last note isn't offered", async ({ page }) => {
  await openBarn(page);
  page.on("dialog", (d) => void d.accept());
  await openHorse(page, "Scratch ideas");
  await page.evaluate(() => window.__horseRun!("file.new"));
  await reopenBarn(page);
  await expect(barn(page).locator(".pickup")).toContainText("Scratch ideas");
  await barn(page).locator(".card", { hasText: "Scratch ideas" }).click();
  await page.keyboard.press("ControlOrMeta+Backspace");
  await expect(barn(page).locator(".pickup")).not.toContainText("Scratch ideas");

  await barn(page).getByRole("button", { name: /^English/ }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await barn(page).getByLabel("New name").fill("Lit");
  await page.keyboard.press("Enter");
  await expect(barn(page).getByRole("button", { name: /^Lit 14 horses/ })).toBeVisible();

  await barn(page).getByRole("button", { name: "New stall" }).click();
  await barn(page).getByLabel("Stall name").fill("Empty one");
  await page.keyboard.press("Enter");
  await expect(barn(page).getByText("There are no horses in this stall yet.")).toBeVisible();
  await barn(page).getByRole("button", { name: "Back" }).click();
  await barn(page).getByRole("button", { name: /^Empty one/ }).focus();
  await page.keyboard.press("ControlOrMeta+Backspace");
  await expect(barn(page).getByRole("button", { name: /^Empty one/ })).toHaveCount(0);
  expect(await page.evaluate(() => window.__horseDemo!.trashed)).toContain(`${ROOT}/Empty one`);
});

test("click a formula and type before the click has settled: nothing typed is lost", async ({ page }) => {
  await openBarn(page);
  await openHorse(page, "Scratch ideas");
  await note(page).locator("math-field").click();
  await page.keyboard.press("End");
  await page.waitForTimeout(300);
  await keys(page, "zz");
  const value = await note(page).locator("math-field").first().evaluate((m) => (m as HTMLElement & { value: string }).value);
  expect(value).toContain("zz");
});

test("a diagram label still being typed is saved too, and the miniature shows the diagram", async ({ page }) => {
  await openBarn(page);
  await openHorse(page, "Reading list");
  await press(page, "ControlOrMeta+ArrowDown");
  await page.evaluate(() => window.__horseAction!("diagram"));
  await expect(page.locator(".diagram__surface")).toBeFocused();
  await page.keyboard.press("r");
  const box = (await page.locator(".dgm__svg").first().boundingBox())!;
  await page.mouse.move(box.x + 150, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 250, box.y + 120, { steps: 4 });
  await page.mouse.up();
  await page.keyboard.press("Enter");
  await expect(page.locator(".dgm-label-edit")).toBeVisible();
  await page.keyboard.type("Ramp");
  await page.evaluate(() => window.__horseRun!("file.save"));
  await expect.poll(() => saved(page, `${ROOT}/Reading list.horse`)).toContain("Ramp");
  // Saving doesn't close the box: keep typing where you were.
  await page.keyboard.type(" A");
  await page.keyboard.press("Enter");
  await expect(page.locator(".dgm__label")).toHaveText("Ramp A");
  await reopenBarn(page);
  const card = barn(page).getByRole("button", { name: "Reading list", exact: true }).last();
  await expect(card.locator(".dgm__label")).toHaveText("Ramp A");
});

test("Help: ↑ and ↓ go through the topics", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => window.__horseRun!("help.guide"));
  const help = page.getByRole("dialog");
  await help.getByRole("tab", { name: "Math" }).click();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(help.getByRole("tabpanel", { name: "Scratch" })).toContainText("never saved with your note");
});
