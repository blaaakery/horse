// File ▸ Export as Word / Markdown / LaTeX in the browser: the download is
// real, so these check what ends up in the file, including a graph drawn into
// the .docx as a picture.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { strFromU8, unzipSync } from "fflate";
import { keys, openMath, openNote, press } from "./helpers";

type Horse = Window & { __horseRun(id: string): void };

async function download(page: Page, id: string): Promise<{ name: string; bytes: Buffer }> {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.evaluate((command) => (window as unknown as Horse).__horseRun(command), id),
  ]);
  return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) };
}

/** A line of text with a fraction and then a curve's formula (the one a new graph plots). */
async function writeNote(page: Page): Promise<void> {
  await openNote(page);
  await keys(page, "Half is ");
  await openMath(page);
  await keys(page, "1/2");
  await press(page, "ControlOrMeta+m");
  await keys(page, " and ");
  await openMath(page);
  await keys(page, "y=x^2");
  await press(page, "ControlOrMeta+m");
}

test("Word: a .docx with real equations", async ({ page }) => {
  await writeNote(page);
  const { name, bytes } = await download(page, "file.exportDocx");
  expect(name).toBe("Untitled.docx");
  const document = strFromU8(unzipSync(bytes)["word/document.xml"]);
  expect(document).toContain("Half is ");
  expect(document.match(/<m:oMath>/g)).toHaveLength(2);
  expect(document).toContain("<m:f>");
});

for (const theme of ["dark", "light"]) {
  test(`Word: a graph goes in as a picture on white paper (${theme} theme)`, async ({ page }) => {
    await writeNote(page);
    await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
    await page.evaluate(() => (window as unknown as { __horseAction(id: string): void }).__horseAction("graph"));
    await expect(page.locator('.note [data-type="graph"] svg')).toBeVisible();
    const zip = unzipSync((await download(page, "file.exportDocx")).bytes);
    const picture = zip["word/media/image1.png"];
    expect(picture, "the graph was drawn").toBeDefined();
    expect(strFromU8(zip["word/document.xml"])).not.toContain("[graph");

    // Look at the picture itself: the corner is paper white in either theme, and the curve is there.
    const seen = await page.evaluate(async (base64) => {
      const image = new Image();
      image.src = `data:image/png;base64,${base64}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
      // Just inside the corner: the very edge can have a grid line on it.
      const inside = [...context.getImageData(20, 20, 1, 1).data];
      let blue = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] < 60 && data[i + 2] > 100) blue++;
      return { inside, width: image.width, blue };
    }, Buffer.from(picture).toString("base64"));
    expect(seen.inside).toEqual([255, 255, 255, 255]);
    expect(seen.width).toBeGreaterThan(1500);
    expect(seen.blue).toBeGreaterThan(500);
  });
}

test("Markdown: formulas stay LaTeX", async ({ page }) => {
  await writeNote(page);
  const { name, bytes } = await download(page, "file.exportMarkdown");
  expect(name).toBe("Untitled.md");
  expect(bytes.toString("utf8")).toBe("Half is $\\frac12$ and $y=x^2$\n");
});

test("LaTeX: the same note as a .tex file", async ({ page }) => {
  await writeNote(page);
  const { name, bytes } = await download(page, "file.exportLatex");
  expect(name).toBe("Untitled.tex");
  expect(bytes.toString("utf8")).toContain("Half is $\\frac12$ and $y=x^2$");
});
