// Milestone 2 "done when" (ROADMAP.md): the Kepler and orbital-energy notes from the
// mockups, typed with the keyboard only and no LaTeX.
import { expect, test } from "@playwright/test";
import { doc, keys, press } from "./helpers";

test("the Kepler and orbital-energy notes can be typed with the keyboard alone", async ({ page }) => {
  test.setTimeout(120_000); // it types two whole notes
  await page.goto("/");
  await page.locator(".note").evaluate((n) => (n as HTMLElement).focus()); // no mouse
  const math = async (s: string) => {
    await page.keyboard.type("$");
    await page.locator("math-field:focus").waitFor();
    await keys(page, s);
  };
  const display = async (s: string) => {
    await page.keyboard.type("$");
    await page.locator("math-field:focus").waitFor();
    await page.keyboard.type("$");
    await page.locator(".math-display math-field:focus").waitFor();
    await keys(page, s);
  };

  await keys(page, "Kepler's third law");
  await press(page, "Enter");
  await keys(page, "For a small body orbiting a mass ");
  await math("M");
  await press(page, "Space");
  await keys(page, " with semi-major axis ");
  await math("a");
  await press(page, "Space");
  await keys(page, ", the period ");
  await math("T");
  await press(page, "Space");
  await keys(page, " satisfies");
  await press(page, "Enter");
  await display("T2=4pi2/GM");
  await press(page, "Space"); // out of the denominator
  await keys(page, "a3");
  await press(page, "Escape");

  await keys(page, "Work against gravity");
  await press(page, "Enter");
  await keys(page, "Moving a satellite of mass ");
  await math("m");
  await press(page, "Space");
  await keys(page, " from radius ");
  await math("r_1");
  await press(page, "Space");
  await press(page, "Space");
  await keys(page, " out to ");
  await math("r_2");
  await press(page, "Space");
  await press(page, "Space");
  await keys(page, " takes work");
  await press(page, "Enter");
  await display("W=int");
  await keys(page, "r_1");
  await press(page, "Space");
  await press(page, "Space");
  await keys(page, "r_2");
  await press(page, "Space");
  await press(page, "Space");
  await keys(page, "GMm/r^2");
  await press(page, "Space");
  await press(page, "Space");
  await press(page, "Space");
  await keys(page, "r");
  await press(page, "Escape");

  await keys(page, "Orbital energy");
  await press(page, "Enter");
  await keys(page, "Setting gravity equal to the centripetal force gives ");
  await math("v2=GM/r");
  await press(page, "Space");
  await press(page, "Space");
  await keys(page, ", so the total energy of any bound orbit is ");
  await math("E=-GMm/2a");
  await press(page, "Space");
  await press(page, "Space");
  await keys(page, ".");
  expect(await doc(page)).toEqual([
    "Kepler's third law",
    "For a small body orbiting a mass {M} with semi-major axis {a}, the period {T} satisfies",
    "[display]{T^2=\\frac{4\\pi^2}{GM}a^3}",
    "Work against gravity",
    "Moving a satellite of mass {m} from radius {r_1} out to {r_2} takes work",
    "[display]{W=\\int_{r_1}^{r_2}\\frac{GMm}{r^2}\\,dr}",
    "Orbital energy",
    "Setting gravity equal to the centripetal force gives {v^2=\\frac{GM}{r}}, so the total energy of any bound orbit is {E=-\\frac{GMm}{2a}}.",
  ]);
  await page.screenshot({ path: "test-results/kepler-note.png" });
});
