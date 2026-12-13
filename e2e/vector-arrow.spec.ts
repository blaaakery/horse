// \vec's arrow is drawn by horse over the middle of whatever is under it
// (src/math/vectorArrow.ts): MathLive's own glyph is hidden, and ours is
// placed from the base's box. (How it looks was checked by eye; this checks
// the placement in a real layout.)
import { expect, test, type Page } from "@playwright/test";
import { keys, latex, openMath, openNote, press } from "./helpers";

/** For each vector arrow in the first field: [distance of our arrow's middle from the base's middle in px, glyph fill]. */
function placements(page: Page): Promise<[number, string][]> {
  return page.evaluate(() => {
    const sh = document.querySelector("math-field")!.shadowRoot!;
    return [...sh.querySelectorAll<HTMLElement>(".ML__accent-combining-char")]
      .filter((a) => a.textContent === "⃗")
      .map((a): [number, string] => {
        const base = a.closest(".ML__vlist")!.firstElementChild!.lastElementChild!.getBoundingClientRect();
        const x = Number.parseFloat(a.style.getPropertyValue("--horse-vec-x"));
        const middle = a.getBoundingClientRect().left + x;
        return [Math.abs(middle - (base.left + base.width / 2)), getComputedStyle(a).webkitTextFillColor];
      });
  });
}

test("a vector's arrow is placed over the middle of a letter, a number or several letters", async ({ page }) => {
  await openNote(page);
  await openMath(page);
  await keys(page, "vecv");
  await press(page, "Space");
  await keys(page, "+vec34");
  await press(page, "Space");
  await keys(page, "+vecAB");
  expect(await latex(page)).toBe("\\vec{v}+\\vec{34}+\\vec{AB}");
  await expect.poll(async () => (await placements(page)).length).toBe(3);
  for (const [offset, fill] of await placements(page)) {
    expect(offset).toBeLessThan(0.5);
    expect(fill).toBe("rgba(0, 0, 0, 0)"); // MathLive's own glyph is hidden
  }
});
