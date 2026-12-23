// Copy as Image (src/math/formulaImage.ts): our canvas drawing against the
// browser's own picture of the same typeset formula, pixel by pixel.
import { writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { openNote } from "./helpers";

test.use({ deviceScaleFactor: 3, viewport: { width: 900, height: 600 } });

const FORMULAS: Record<string, string> = {
  quadratic: "x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}",
  kepler: "T^2=\\frac{4\\pi^2}{G\\left(M+m\\right)}a^3",
  integral: "\\int_0^{\\infty}e^{-x^2}\\,dx=\\frac{\\sqrt{\\pi}}{2}",
  sum: "\\sum_{n=1}^{N}\\frac{1}{n^2}+\\prod_{k}k",
  nested: "\\sqrt{1+\\sqrt{1+\\sqrt{\\frac{a}{1+\\frac{b}{c}}}}}",
  matrix: "\\begin{pmatrix}a&b&c\\\\d&e&f\\\\g&h&i\\end{pmatrix}",
  bigbrackets: "\\left[\\frac{\\frac{a}{b}}{\\frac{c}{d}}\\right]\\left\\{\\frac{x^2}{\\frac{1}{2}}\\right\\}\\left|\\frac{y}{z}\\right|",
  vectors: "\\vec{F}=m\\vec{a},\\;\\vec{AB}\\cdot\\vec{v}",
  unit: "g=9.8\\left.\\mathrm{\\frac{m}{s^2}}\\right.",
  accents: "\\hat{x}+\\bar{y}+\\dot{z}+\\overline{AB}+\\underline{CD}",
  stretchy: "\\overrightarrow{PQR}+\\underbrace{a+b+c}_{3}+\\overbrace{xyz}^{n}",
  cases: "f(x)=\\begin{cases}x^2&x>0\\\\-x&x\\le0\\end{cases}",
  root3: "\\sqrt[3]{x+y}\\;\\lim_{h\\to0}\\frac{f(x+h)-f(x)}{h}",
  magnitude: "m-M=5\\log_{10}\\left(\\frac{d}{10}\\right)",
  tallroot: "\\sqrt{\\sum_{i=1}^{n}\\frac{\\left(x_i-\\mu\\right)^2}{n}}",
  empty: "\\int_{\\placeholder{}}^{\\placeholder{}}f\\,dx+\\frac{\\placeholder{}}{2}",
};

for (const [name, latex] of Object.entries(FORMULAS)) {
  test(`picture of ${name}`, async ({ page }, testInfo) => {
    await openNote(page);
    const made = await page.evaluate(async (latex) => {
      const path = "/src/math/formulaImage.ts";
      const m = await import(/* @vite-ignore */ path);
      const image = await m.formulaToPng(latex, { fontSize: 24 });
      const url = await new Promise<string>((done) => {
        const r = new FileReader();
        r.onload = () => done(r.result as string);
        r.readAsDataURL(image.png);
      });
      // The same formula typeset on a white sheet, for the browser to draw.
      const sheet = document.createElement("div");
      sheet.style.cssText = "position:fixed;inset:0;background:white;z-index:999";
      const box = m.typesetFormula(latex, 24, "#000000");
      box.style.left = "100px";
      box.style.top = "200px";
      sheet.append(box);
      document.body.append(sheet);
      await document.fonts.ready;
      const arrows = "/src/math/vectorArrow.ts";
      (await import(/* @vite-ignore */ arrows)).centerArrows(box);
      const { width, height, left, top, descent } = image;
      return { url, width, height, left, top, descent };
    }, latex);

    const real = await page.screenshot({
      scale: "device",
      clip: { x: 100 + made.left, y: 200 + made.top, width: made.width, height: made.height },
    });
    const ours = Buffer.from(made.url.split(",")[1]!, "base64");
    writeFileSync(testInfo.outputPath("ours.png"), ours);
    writeFileSync(testInfo.outputPath("real.png"), real);

    const diff = await page.evaluate(
      async ([a, b]) => {
        /** Which pixels are inked, on white. */
        const ink = async (src: string, w: number, h: number) => {
          const img = new Image();
          img.src = src;
          await img.decode();
          const c = document.createElement("canvas");
          c.width = w || img.width;
          c.height = h || img.height;
          const g = c.getContext("2d")!;
          g.fillStyle = "white";
          g.fillRect(0, 0, c.width, c.height);
          g.drawImage(img, 0, 0);
          const d = g.getImageData(0, 0, c.width, c.height).data;
          const dark = Array.from({ length: c.width * c.height }, (_, i) => d[i * 4]!);
          return { dark, w: c.width, h: c.height };
        };
        const A = await ink(a!, 0, 0);
        const B = await ink(b!, A.w, A.h);
        // Ink in one picture with none within 2 pixels of it in the other.
        const lost = (from: typeof A, to: typeof A) => {
          let total = 0;
          let missing = 0;
          for (let y = 0; y < from.h; y++)
            for (let x = 0; x < from.w; x++) {
              if (from.dark[y * from.w + x]! > 100) continue;
              total++;
              let found = false;
              for (let dy = -2; dy <= 2 && !found; dy++)
                for (let dx = -2; dx <= 2 && !found; dx++) {
                  const v = to.dark[(y + dy) * to.w + x + dx];
                  if (v !== undefined && v < 190) found = true;
                }
              if (!found) missing++;
            }
          return { total, share: total ? missing / total : 1 };
        };
        return { ours: lost(A, B), real: lost(B, A) };
      },
      [made.url, `data:image/png;base64,${real.toString("base64")}`],
    );
    console.log(name, "extra", (diff.ours.share * 100).toFixed(2), "% missing", (diff.real.share * 100).toFixed(2), "%", made.width, made.height, made.descent.toFixed(2));
    expect(diff.ours.total).toBeGreaterThan(200);
    expect(diff.ours.share).toBeLessThan(0.02);
    expect(diff.real.share).toBeLessThan(0.02);
    expect(made.descent).toBeGreaterThan(0);
    expect(made.descent).toBeLessThan(made.height);
  });
}

test("descent is the distance from the baseline to the bottom", async ({ page }) => {
  await openNote(page);
  const [x, p, frac] = await page.evaluate(async () => {
    const path = "/src/math/formulaImage.ts";
    const m = await import(/* @vite-ignore */ path);
    const out: { descent: number; height: number }[] = [];
    for (const latex of ["x", "p", "\\frac{a}{b}"]) out.push(await m.formulaToPng(latex, { fontSize: 100 }));
    return out.map((i) => ({ descent: i.descent, height: i.height }));
  });
  // "x" sits on the baseline (1px of air); "p" hangs about 0.2em below; a fraction hangs much further.
  expect(x!.descent).toBeGreaterThan(0.5);
  expect(x!.descent).toBeLessThan(4);
  expect(p!.descent).toBeGreaterThan(17);
  expect(p!.descent).toBeLessThan(28);
  expect(frac!.descent).toBeGreaterThan(60);
});
