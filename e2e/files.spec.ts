// Milestone 3, step 2: New / Open / Save / Save As, the unsaved dot in the title,
// and what happens to your changes. Runs against the browser stand-in for files
// (src/io/browserFiles.ts): Save downloads a file, Open takes an upload.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { strFromU8, unzipSync } from "fflate";
import { doc, keys, openDisplay, openMath, openNote, press } from "./helpers";

test.beforeEach(async ({ page }) => {
  await openNote(page);
});

test("a new note is Untitled with no unsaved dot", async ({ page }) => {
  await expect(page).toHaveTitle("Untitled — horse");
});

test("typing marks the note as changed with a dot in the title", async ({ page }) => {
  await keys(page, "hello");
  await expect(page).toHaveTitle("● Untitled — horse");
});

test("Save writes a .horse file with the note in it, and clears the dot", async ({ page }) => {
  await keys(page, "Kepler");
  await press(page, "Enter");
  await openMath(page);
  await keys(page, "x^2");
  const download = page.waitForEvent("download");
  await press(page, "ControlOrMeta+s");
  const file = await download;
  expect(file.suggestedFilename()).toBe("Untitled.horse");
  await expect(page).toHaveTitle("Untitled — horse");

  const files = unzipSync(new Uint8Array(readFileSync(await file.path())));
  expect(Object.keys(files).sort()).toEqual(["content.json", "manifest.json", "meta.json"]);
  const content = strFromU8(files["content.json"]);
  expect(content).toContain("Kepler");
  expect(content).toContain('"latex": "x^2"');
});

test("Open brings a saved note back, formulas included, with no dot and nothing to Undo", async ({ page }) => {
  await keys(page, "Orbits");
  await press(page, "Enter");
  await openDisplay(page);
  await keys(page, "E=-GMm/2a");
  const download = page.waitForEvent("download");
  await press(page, "ControlOrMeta+s");
  const saved = await (await download).path();

  // Change the note, then open the saved one over it.
  await press(page, "Escape");
  await keys(page, "scribble");
  await expect(page).toHaveTitle(/^● /);
  page.once("dialog", (d) => void d.accept()); // "Save changes?" → this is the unsaved-changes question
  const download2 = page.waitForEvent("download"); // accepting it saves first
  const chooser = page.waitForEvent("filechooser");
  await press(page, "ControlOrMeta+o");
  await download2;
  await (await chooser).setFiles(saved);
  await page.waitForTimeout(600);

  expect(await doc(page)).toEqual(["Orbits", "[display]{E=-\\frac{GMm}{2a}}", ""]); // the editor keeps an empty line below a formula
  await expect(page).toHaveTitle(/^[^●].* — horse$/); // takes the file's name (a random one here), and no dot
  await page.locator(".note").click();
  await press(page, "ControlOrMeta+z"); // Undo must not empty the note you just opened
  expect((await doc(page))[0]).toBe("Orbits");
});

test("a file that isn't a note shows a plain message and keeps what you had", async ({ page }) => {
  await keys(page, "keep me");
  await press(page, "Escape"); // (no formula open; harmless)
  page.once("dialog", (d) => void d.accept()); // the unsaved-changes question
  const chooser = page.waitForEvent("filechooser");
  const download = page.waitForEvent("download");
  await press(page, "ControlOrMeta+o");
  await download; // the "save first" step
  const alert = page.waitForEvent("dialog");
  await (await chooser).setFiles({ name: "junk.horse", mimeType: "application/zip", buffer: Buffer.from("not a zip") });
  const message = (await alert).message();
  expect(message).toContain("couldn’t open “junk”"); // lowercase, but the name keeps its case (D-024)
  await (await alert).accept();
  expect((await doc(page))[0]).toBe("keep me");
});
