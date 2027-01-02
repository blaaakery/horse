// Diagram blocks: drawing with the mouse, glue, labels, forces, undo and round trips.
import { expect, test, type Page } from "@playwright/test";
import { keys, openNote, press } from "./helpers";

test.use({ viewport: { width: 1440, height: 900 } });

type Item = {
  id: string;
  type: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  dashed: boolean;
  color: string;
  fill: boolean;
  a: { x: number; y: number; glue?: string };
  b: { x: number; y: number; glue?: string };
  attached?: boolean;
  angle?: number;
  points?: { x: number; y: number }[];
};
type Json = { type: string; attrs?: Record<string, unknown>; content?: Json[] };
type TestEditor = { getJSON(): Json; commands: { setContent(c: unknown): boolean }; getHTML(): string };

const json = (page: Page) => page.locator(".note").evaluate((n) => (n as HTMLElement & { editor: TestEditor }).editor.getJSON());
const diagrams = async (page: Page) => ((await json(page)).content ?? []).filter((b) => b.type === "diagramBlock");
const items = async (page: Page, n = 0): Promise<Item[]> => ((await diagrams(page))[n]?.attrs?.items as Item[]) ?? [];
const run = (page: Page, id: string) => page.evaluate((a) => window.__horseAction?.(a as never), id);
const surface = (page: Page, n = 0) => page.locator(".diagram__surface").nth(n);

async function insert(page: Page, n = 0) {
  await run(page, "diagram");
  await expect(surface(page, n)).toBeFocused();
}

/** A point of the nth diagram, in diagram coordinates, as screen coordinates. */
async function at(page: Page, x: number, y: number, n = 0): Promise<[number, number]> {
  const svg = page.locator(".dgm__svg").nth(n);
  const box = (await svg.boundingBox())!;
  const view = Number((await svg.getAttribute("viewBox"))!.split(" ")[2]);
  const k = box.width / view;
  return [box.x + x * k, box.y + y * k];
}

async function drag(page: Page, from: [number, number], to: [number, number], n = 0) {
  await page.mouse.move(...(await at(page, ...from, n)));
  await page.mouse.down();
  await page.mouse.move(...(await at(page, ...to, n)), { steps: 6 });
  await page.mouse.up();
}
const click = async (page: Page, x: number, y: number, n = 0) => page.mouse.click(...(await at(page, x, y, n)));

/** A box from (80,40) to (176,96), drawn with the mouse. */
async function box(page: Page) {
  await press(page, "r");
  await drag(page, [80, 40], [176, 96]);
  await expect.poll(async () => (await items(page)).length).toBeGreaterThan(0);
}

test("Insert ▸ Diagram makes an empty diagram ready to draw in, with a line after it", async ({ page }) => {
  await openNote(page);
  await insert(page);
  await expect(page.getByRole("toolbar", { name: "Diagram tools" })).toBeVisible();
  await expect(page.locator(".diagram__hint")).toContainText("Drag to draw");
  const blocks = (await json(page)).content!;
  expect(blocks.map((b) => b.type)).toEqual(["diagramBlock", "paragraph"]);
});

test("drawing a box snaps to the grid, and each gesture is one undo step", async ({ page }) => {
  await openNote(page);
  await insert(page);
  await press(page, "r");
  await drag(page, [81, 41], [177, 95]);
  expect((await items(page))[0]).toMatchObject({ type: "rect", x: 80, y: 40, w: 96, h: 56, color: "blue", fill: true });
  // Move it straight away, well within ProseMirror's grouping time.
  await drag(page, [128, 68], [328, 68]);
  expect((await items(page))[0].x).toBe(280);
  await press(page, "ControlOrMeta+z");
  expect((await items(page))[0].x).toBe(80);
  await expect(surface(page)).toBeFocused();
  await press(page, "ControlOrMeta+z");
  expect(await items(page)).toEqual([]);
  await press(page, "ControlOrMeta+Shift+z");
  await press(page, "ControlOrMeta+Shift+z");
  expect((await items(page))[0].x).toBe(280);
  await expect(page.locator(".diagram--editing")).toBeVisible();
});

test("an arrow dropped on shapes glues to their outlines and follows them", async ({ page }) => {
  await openNote(page);
  await insert(page);
  await box(page);
  await press(page, "o");
  await drag(page, [320, 40], [416, 96]);
  await press(page, "a");
  await drag(page, [150, 68], [360, 68]);
  let [r, o, arrow] = await items(page);
  expect(arrow).toMatchObject({ type: "arrow", a: { glue: r.id, x: 176, y: 68 }, b: { glue: o.id, x: 320, y: 68 } });
  await press(page, "Escape"); // clear the selection
  await drag(page, [360, 68], [360, 164]);
  [r, o, arrow] = await items(page);
  expect(arrow.a.glue).toBe(r.id);
  expect(arrow.b.glue).toBe(o.id);
  expect(arrow.b.y).toBeGreaterThan(100); // it touches the moved ellipse's outline
  expect(arrow.a.y).toBeGreaterThan(68);
  // Deleting a shape leaves the line where it was.
  await click(page, 100, 50);
  await press(page, "Delete");
  const left = await items(page);
  expect(left.map((i) => i.type)).toEqual(["ellipse", "arrow"]);
  expect(left[1].a.glue).toBeUndefined();
});

test("marquee, shift-click, nudge, duplicate, copy, cut, paste, select all, order", async ({ page }) => {
  await openNote(page);
  await insert(page);
  await box(page);
  await press(page, "o");
  await drag(page, [240, 40], [336, 96]);
  await press(page, "Escape");
  await drag(page, [20, 8], [400, 140]); // marquee
  await press(page, "Shift+ArrowRight");
  expect((await items(page)).map((i) => i.x)).toEqual([90, 250]);
  await press(page, "ArrowDown");
  expect((await items(page)).map((i) => i.y)).toEqual([41, 41]);
  await press(page, "ControlOrMeta+d");
  expect(await items(page)).toHaveLength(4);
  await press(page, "Delete");
  expect(await items(page)).toHaveLength(2);
  await expect(page.locator(".diagram-block")).toHaveCount(1); // shapes went, not the block
  await press(page, "ControlOrMeta+a");
  await press(page, "ControlOrMeta+c");
  await press(page, "ControlOrMeta+v");
  expect(await items(page)).toHaveLength(4);
  await press(page, "ControlOrMeta+x");
  expect(await items(page)).toHaveLength(2);
  await press(page, "ControlOrMeta+v");
  expect(await items(page)).toHaveLength(4);
  await press(page, "Escape");
  await click(page, 100, 50);
  await press(page, "]");
  expect((await items(page)).at(-1)!.x).toBe(90);
  await page.keyboard.down("Shift");
  await click(page, 290, 60);
  await page.keyboard.up("Shift");
  await press(page, "h");
  expect((await items(page)).filter((i) => i.dashed)).toHaveLength(2);
  await press(page, "k");
  expect((await items(page)).filter((i) => i.color === "l1")).toHaveLength(2);
});

test("resize handles, Shift for circles, Option to skip snapping", async ({ page }) => {
  await openNote(page);
  await insert(page);
  await press(page, "o");
  await page.keyboard.down("Shift");
  await drag(page, [80, 40], [160, 100]);
  await page.keyboard.up("Shift");
  let [c] = await items(page);
  expect(c.w).toBe(c.h);
  await drag(page, [c.x + c.w, c.y + c.h], [c.x + c.w + 48, c.y + c.h]);
  [c] = await items(page);
  expect(c.w).toBe(128);
  await page.keyboard.down("Alt");
  await drag(page, [c.x + 40, c.y + 30], [c.x + 43, c.y + 37]);
  await page.keyboard.up("Alt");
  expect((await items(page))[0]).toMatchObject({ x: 83, y: 47 });
});

test("typing with a shape selected labels it; math labels use a real field", async ({ page }) => {
  await openNote(page);
  await insert(page);
  await box(page);
  await keys(page, "Block m");
  await press(page, "Enter");
  expect((await items(page))[0].label).toBe("Block m");
  await expect(surface(page)).toBeFocused();
  await expect(page.locator(".dgm__label")).toHaveText("Block m");

  await press(page, "Enter"); // edit it again
  await keys(page, " $");
  await expect(page.locator(".dgm-label-edit math-field")).toBeFocused();
  await keys(page, "vec");
  await keys(page, "F");
  await press(page, "Escape"); // out of the formula
  await press(page, "Enter");
  expect((await items(page))[0].label).toBe("Block m $\\vec{F}$");
  await expect(page.locator(".dgm__label .formula")).toBeVisible();
  await press(page, "ControlOrMeta+z");
  expect((await items(page))[0].label).toBe("Block m");
});

test("typing straight through `$` loses no letters", async ({ page }) => {
  await openNote(page);
  await insert(page);
  await box(page);
  // No waiting for the formula field to appear, as a fast typist would.
  await keys(page, "$vecF");
  await press(page, "Escape");
  await press(page, "Enter");
  expect((await items(page))[0].label).toBe("$\\vec{F}$");
  await press(page, "Enter");
  await keys(page, " $theta");
  await press(page, "Space");
  await press(page, "Enter");
  expect((await items(page))[0].label).toBe("$\\vec{F}$ $\\theta$");
});

test("free-body forces: f adds one in the next free direction, Tab moves on", async ({ page }) => {
  await openNote(page);
  await insert(page);
  await press(page, "r");
  await click(page, 312, 120); // a click drops a default box
  await press(page, "f");
  await expect(page.getByRole("textbox", { name: "Label" })).toBeFocused();
  await keys(page, "F_g");
  await press(page, "Tab");
  await keys(page, "F_N");
  await press(page, "Tab");
  await keys(page, "F_a");
  await press(page, "Enter");
  const [body, ...forces] = await items(page);
  expect(forces.map((f) => f.label)).toEqual(["F_g", "F_N", "F_a"]);
  expect(forces.every((f) => f.attached && f.a.glue === body.id)).toBe(true);
  expect(forces[0].b.y).toBeGreaterThan(forces[0].a.y); // down
  expect(forces[1].b.y).toBeLessThan(forces[1].a.y); // up
  expect(forces[2].b.x).toBeGreaterThan(forces[2].a.x); // right
  await expect(page.locator(".dgm__label .formula")).toHaveCount(3);
  // Moving the body carries the whole set.
  await press(page, "Escape");
  await drag(page, [body.x + 20, body.y + 20], [body.x + 100, body.y + 20]);
  const moved = await items(page);
  expect(moved[1].b.x - forces[0].b.x).toBeCloseTo(moved[0].x - body.x, 0);
  expect(moved[1].b.x - moved[1].a.x).toBeCloseTo(0, 0);
});

test("text tool, double-click on empty space, lines with Shift and curved arrows", async ({ page }) => {
  await openNote(page);
  await insert(page);
  await press(page, "t");
  await click(page, 100, 40);
  await keys(page, "Sun");
  await press(page, "Enter");
  await page.mouse.dblclick(...(await at(page, 300, 40)));
  await keys(page, "Earth");
  await press(page, "Enter");
  await page.mouse.dblclick(...(await at(page, 500, 40)));
  await press(page, "Enter"); // left empty: nothing is kept
  expect((await items(page)).map((i) => i.label)).toEqual(["Sun", "Earth"]);
  await press(page, "l");
  await page.keyboard.down("Shift");
  await drag(page, [40, 200], [200, 206]);
  await page.keyboard.up("Shift");
  let line = (await items(page))[2];
  expect(line.b.y).toBeCloseTo(line.a.y, 1);
  await press(page, "c");
  await drag(page, [240, 200], [400, 200]);
  line = (await items(page))[3];
  expect(line.type).toBe("curve");
  await expect(page.locator(".dgm__svg path").last()).toHaveAttribute("d", /Q/);
});

test("Esc backs out: tool, selection, then editing, to the line below", async ({ page }) => {
  await openNote(page);
  await insert(page);
  await box(page);
  await press(page, "o");
  await press(page, "Escape");
  await expect(page.getByRole("button", { name: "Select" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".dgm__handle").first()).toBeVisible();
  await press(page, "Escape");
  await expect(page.locator(".dgm__handle")).toHaveCount(0);
  await press(page, "Escape");
  await expect(page.locator(".diagram--editing")).toHaveCount(0);
  await keys(page, "after");
  const blocks = (await json(page)).content!;
  expect(blocks[1].content).toEqual([{ type: "text", text: "after" }]);
});

test("selecting, Enter to draw again, clicking away, and the height edge", async ({ page }) => {
  await openNote(page);
  await insert(page);
  await box(page);
  await page.getByRole("button", { name: "Done" }).click();
  await keys(page, "text");
  await click(page, 500, 100); // one click selects the block
  await expect(page.locator(".diagram.is-selected")).toHaveCount(1);
  await expect(page.locator(".dgm__handle")).toHaveCount(8);
  await press(page, "Enter");
  await expect(surface(page)).toBeFocused();
  await page.locator(".note p").last().click();
  await expect(page.locator(".diagram--editing")).toHaveCount(0);
  await keys(page, "!");
  expect((await items(page)).length).toBe(1);

  await page.mouse.dblclick(...(await at(page, 500, 100)));
  const grip = page.getByRole("separator", { name: "Diagram height" });
  const g = (await grip.boundingBox())!;
  const before = (await diagrams(page))[0].attrs!.height as number;
  await page.mouse.move(g.x + 200, g.y + 3);
  await page.mouse.down();
  await page.mouse.move(g.x + 200, g.y + 99, { steps: 4 });
  await page.mouse.up();
  const after = (await diagrams(page))[0].attrs!.height as number;
  expect(after).toBeGreaterThan(before + 0.8);
  await grip.focus();
  await press(page, "ArrowUp");
  expect((await diagrams(page))[0].attrs!.height).toBe(after - 0.25);
});

test("round trip through the document and HTML, and two diagrams stay apart", async ({ page }) => {
  await openNote(page);
  await insert(page);
  await box(page);
  await keys(page, "Sun");
  await press(page, "Enter");
  await press(page, "Escape");
  await press(page, "Escape");
  await insert(page, 1);
  await press(page, "o");
  await drag(page, [240, 40], [336, 96], 1);
  expect((await items(page, 0)).map((i) => i.type)).toEqual(["rect"]);
  expect((await items(page, 1)).map((i) => i.type)).toEqual(["ellipse"]);

  const saved = await json(page);
  for (const content of [saved, "html"] as const) {
    await page.locator(".note").evaluate((n, c) => {
      const editor = (n as HTMLElement & { editor: TestEditor }).editor;
      const value = c === "html" ? editor.getHTML() : c;
      editor.commands.setContent("<p></p>");
      editor.commands.setContent(value);
    }, content);
    expect(await diagrams(page)).toEqual(saved.content!.filter((b) => b.type === "diagramBlock"));
  }
  await expect(page.locator(".dgm__label")).toHaveText("Sun");
});

test("copy and paste of the whole block, and damaged data still opens", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openNote(page);
  await insert(page);
  await box(page);
  await page.getByRole("button", { name: "Done" }).click();
  await click(page, 500, 100);
  await press(page, "ControlOrMeta+c");
  await page.locator(".note p").last().click();
  await press(page, "ControlOrMeta+v");
  await expect(page.locator(".diagram-block")).toHaveCount(2);
  expect(await items(page, 1)).toEqual(await items(page, 0));

  await page.locator(".note").evaluate((n) => {
    (n as HTMLElement & { editor: TestEditor }).editor.commands.setContent({
      type: "doc",
      content: [{ type: "diagramBlock", attrs: { items: [null, 7, { type: "rect", x: "no" }, { type: "arrow" }], height: "tall" } }],
    });
  });
  await expect(page.locator(".dgm__svg [data-item] rect")).toHaveCount(1);
});

test("the Navigator lists diagrams", async ({ page }) => {
  await openNote(page);
  await insert(page);
  await press(page, "r");
  await press(page, "Enter");
  await keys(page, "Cart");
  await press(page, "Enter");
  await page.evaluate(() => window.__horseRun?.("view.navigator"));
  await expect(page.getByRole("treeitem", { name: "Cart" })).toBeVisible();
});

test("`$` on a selected shape opens a formula straight away", async ({ page }) => {
  await openNote(page);
  await insert(page);
  await box(page);
  await keys(page, "$theta");
  await press(page, "Space");
  await press(page, "Enter");
  expect((await items(page))[0].label).toBe("$\\theta$");
});

test("a label still being typed survives clicking elsewhere", async ({ page }) => {
  await openNote(page);
  await insert(page);
  await box(page);
  await keys(page, "Mass");
  await click(page, 500, 180); // empty canvas
  await expect.poll(async () => (await items(page))[0].label).toBe("Mass");
  await click(page, 100, 50);
  await press(page, "Enter");
  await keys(page, " two");
  await page.locator(".note p").last().click(); // out of the diagram
  await expect(page.locator(".diagram--editing")).toHaveCount(0);
  expect((await items(page))[0].label).toBe("Mass two");
  await keys(page, "typed");
  expect((await json(page)).content!.at(-1)!.content).toEqual([{ type: "text", text: "typed" }]);
});

test("Option and an arrow aims a force; drawing works zoomed in", async ({ page }) => {
  await openNote(page);
  await page.evaluate(() => window.__horseRun?.("view.zoomIn"));
  await insert(page);
  await box(page);
  expect((await items(page))[0]).toMatchObject({ x: 80, y: 40, w: 96, h: 56 });
  await press(page, "f");
  await press(page, "Alt+ArrowRight");
  await keys(page, "Push");
  await press(page, "Enter");
  const [, force] = await items(page);
  expect(force.label).toBe("Push");
  expect(force.b.x).toBeGreaterThan(force.a.x);
  expect(force.b.y).toBeCloseTo(force.a.y, 0);
});

test("a polygon is clicked out, closes on its first corner, and is one undo step", async ({ page }) => {
  await openNote(page);
  await insert(page);
  await press(page, "p");
  await click(page, 80, 200);
  await click(page, 320, 200);
  await click(page, 320, 80);
  await expect(page.locator("[data-drawing='3']")).toBeVisible();
  expect(await items(page)).toHaveLength(0);
  await click(page, 80, 200);
  expect((await items(page))[0]).toMatchObject({ type: "polygon", x: 80, y: 80, w: 240, h: 120 });
  await expect(page.locator(".dgm__svg [data-item='polygon'] polygon")).toHaveCount(1);
  await drag(page, [320, 80], [320, 40]);
  expect((await items(page))[0]).toMatchObject({ y: 40, h: 160 });
  await press(page, "ControlOrMeta+z");
  await press(page, "ControlOrMeta+z");
  expect(await items(page)).toHaveLength(0);
});

test("a double-click ends a polygon without opening a label, and another tool keeps it", async ({ page }) => {
  await openNote(page);
  await insert(page);
  await press(page, "p");
  await click(page, 80, 200);
  await click(page, 240, 200);
  await page.mouse.dblclick(...(await at(page, 160, 80)));
  expect(await items(page)).toHaveLength(1);
  await expect(page.locator(".dgm-label-edit")).toHaveCount(0);
  await press(page, "p");
  await click(page, 320, 200);
  await click(page, 440, 200);
  await click(page, 440, 80);
  await page.getByRole("button", { name: "Box", exact: true }).click();
  expect(await items(page)).toHaveLength(2);
  await expect(page.locator("[data-drawing]")).toHaveCount(0);
});

test("the Snap button lays a box on a slanted line, then offers to straighten it", async ({ page }) => {
  await openNote(page);
  await insert(page);
  await press(page, "l");
  await drag(page, [80, 200], [400, 40]);
  const snap = page.locator(".diagram__snap");
  await expect(snap).toHaveCount(0);
  await press(page, "r");
  await drag(page, [160, 40], [240, 88]);
  await expect(snap).toHaveText("Snap");
  await snap.hover();
  await expect(page.locator("polygon.dgm__glue")).toHaveCount(1);
  await snap.click();
  let box = (await items(page))[1]!;
  expect(box.angle).toBeCloseTo((Math.atan2(-160, 320) * 180) / Math.PI, 0);
  expect(box).toMatchObject({ w: 80, h: 48 });
  await expect(snap).toHaveText("Straighten");
  await expect(surface(page)).toBeFocused();
  await press(page, "ControlOrMeta+z");
  expect((await items(page))[1]!.angle).toBeUndefined();
  await press(page, "/");
  expect((await items(page))[1]!.angle).toBeLessThan(0);
  await press(page, "/");
  box = (await items(page))[1]!;
  expect(box.angle).toBeUndefined();
});

test("a force dragged nearly square to a tilted box snaps, with a right-angle mark while it's held", async ({ page }) => {
  await openNote(page);
  await insert(page);
  await press(page, "l");
  await drag(page, [80, 200], [400, 40]);
  await press(page, "r");
  await drag(page, [160, 40], [240, 88]);
  await page.locator(".diagram__snap").click();
  const box = (await items(page))[1]!;
  const c = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  const r = ((box.angle! - 90) * Math.PI) / 180;
  const out = { x: Math.cos(r), y: Math.sin(r) };
  await press(page, "a");
  await page.mouse.move(...(await at(page, c.x, c.y)));
  await page.mouse.down();
  await page.mouse.move(...(await at(page, c.x + out.x * 80 + 6, c.y + out.y * 80 + 3)), { steps: 5 });
  await expect(page.locator("[data-square]")).toHaveCount(1);
  await page.mouse.up();
  await expect(page.locator("[data-square]")).toHaveCount(0);
  const arrow = (await items(page))[2]!;
  const angle = (Math.atan2(arrow.b.y - arrow.a.y, arrow.b.x - arrow.a.x) * 180) / Math.PI;
  expect(angle).toBeCloseTo(box.angle! - 90, 0);
});
