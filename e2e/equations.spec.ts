// Equation numbers, references, `@`, and pasting formulas.
import { expect, test, type Page } from "@playwright/test";
import type { Editor } from "@tiptap/core";
import { keys, openDisplay, openNote, press } from "./helpers";

type NoteElement = HTMLElement & { editor: Editor };

/** Paste into the page, as the system clipboard would. */
async function paste(page: Page, data: Record<string, string>): Promise<void> {
  await page.locator(".note").evaluate((el, data) => {
    const dt = new DataTransfer();
    for (const [type, value] of Object.entries(data)) dt.setData(type, value);
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  }, data);
  await page.waitForTimeout(300);
}

/** A note written in HTML (quicker than typing it). */
async function setNote(page: Page, html: string): Promise<void> {
  await openNote(page);
  await paste(page, { "text/html": `<meta data-pm-slice="0 0 []">${html}` });
}

const eq = (latex: string, numbered = true, id = "") =>
  `<div data-type="display-math" data-latex="${latex}"${numbered ? ' data-numbered="true"' : ""}${id ? ` data-math-id="${id}"` : ""}></div>`;
const ref = (id: string) => `<span data-type="equation-ref" data-target="${id}"></span>`;

const numbers = (page: Page) => page.locator(".note .math-display .eq-num").allTextContents();
const refs = (page: Page) => page.locator(".note .eq-ref").allTextContents();
const list = (page: Page) => page.locator(".eqlist");
const rows = (page: Page) => page.locator(".eqlist [role=option]");

/** The note's blocks and inline pieces, as short strings. */
const shape = (page: Page) =>
  page.locator(".note").evaluate((el) => {
    const out: string[] = [];
    (el as NoteElement).editor.state.doc.descendants((n) => {
      if (n.isText) out.push(n.text!);
      else if (n.type.name.endsWith("Math")) out.push(`${n.type.name}:${String(n.attrs.latex)}`);
      else if (n.type.name !== "paragraph") out.push(n.type.name);
    });
    return out;
  });

const ids = (page: Page) =>
  page.locator(".note").evaluate((el) => {
    const out: (string | null)[] = [];
    (el as NoteElement).editor.state.doc.descendants((n) => {
      if (n.type.name === "displayMath") out.push(n.attrs.mathId as string | null);
    });
    return out;
  });

/** Put the caret at the end of the last line. */
const toEnd = (page: Page) => page.locator(".note").evaluate((el) => void (el as NoteElement).editor.commands.focus("end"));

test.describe("numbers", () => {
  test("count from the top and follow edits without rebuilding the fields", async ({ page }) => {
    await setNote(page, `${eq("a=1")}<p>x</p>${eq("b=2", false)}${eq("c=3")}<p>end</p>`);
    expect(await numbers(page)).toEqual(["(1)", "", "(2)"]);
    const last = page.locator(".note math-field").last();
    await last.evaluate((m) => ((m as HTMLElement & { mark?: number }).mark = 1));
    // A numbered one added at the top renumbers the rest.
    await page.locator(".note").evaluate((el) => {
      const { editor } = el as NoteElement;
      editor.commands.insertContentAt(0, { type: "displayMath", attrs: { latex: "z", numbered: true } });
    });
    expect(await numbers(page)).toEqual(["(1)", "(2)", "", "(3)"]);
    expect(await last.evaluate((m) => (m as HTMLElement & { mark?: number }).mark)).toBe(1);
    await page.locator(".note").evaluate((el) => {
      (el as NoteElement).editor.commands.deleteRange({ from: 0, to: 1 });
    });
    expect(await numbers(page)).toEqual(["(1)", "", "(2)"]);
  });

  test("⌘⇧N inside the formula, undone and redone", async ({ page }) => {
    await openNote(page);
    await openDisplay(page);
    await keys(page, "a=b");
    await press(page, "ControlOrMeta+Shift+n");
    expect(await numbers(page)).toEqual(["(1)"]);
    await expect(page.locator(".math-display math-field:focus")).toHaveCount(1);
    await page.waitForTimeout(300);
    await press(page, "ControlOrMeta+Shift+n");
    expect(await numbers(page)).toEqual([""]);
    await page.waitForTimeout(300);
    await press(page, "ControlOrMeta+Shift+n");
    await press(page, "Escape");
    await press(page, "ControlOrMeta+z");
    expect(await numbers(page)).toEqual([""]);
    await press(page, "ControlOrMeta+Shift+z");
    expect(await numbers(page)).toEqual(["(1)"]);
  });

  test("a selected formula, the menu action, and the number area", async ({ page }) => {
    await setNote(page, `<p>a</p>${eq("a=1", false)}<p>b</p>`);
    const button = page.locator(".eq-num");
    await expect(button).toHaveCSS("opacity", "0");
    await page.locator(".math-display").hover();
    await expect(button).toHaveCSS("opacity", "0.6");
    await button.click();
    expect(await numbers(page)).toEqual(["(1)"]);
    await button.click();
    expect(await numbers(page)).toEqual([""]);
    await page.locator(".note").evaluate((el) => void (el as NoteElement).editor.chain().focus().setNodeSelection(3).run());
    await press(page, "ControlOrMeta+Shift+n");
    expect(await numbers(page)).toEqual(["(1)"]);
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__horseAction!("numberEquation"));
    expect(await numbers(page)).toEqual([""]);
  });

  test("a ⌘↵ derivation line starts un-numbered", async ({ page }) => {
    await openNote(page);
    await openDisplay(page);
    await keys(page, "a=b");
    await press(page, "ControlOrMeta+Shift+n");
    await press(page, "ControlOrMeta+Enter");
    expect(await numbers(page)).toEqual(["(1)", ""]);
  });
});

test.describe("references", () => {
  test("@ lists equations, filters, and inserts a live number", async ({ page }) => {
    await setNote(page, `${eq("T^2=a^3", false)}${eq("\\int_0^1 x\\,dx")}<p>see</p>`);
    await toEnd(page);
    await keys(page, " @");
    await expect(rows(page)).toHaveCount(2);
    await expect(rows(page).first()).toContainText("(1)"); // numbered first
    await keys(page, "integ");
    await expect(rows(page)).toHaveCount(1);
    await press(page, "Backspace");
    await press(page, "Backspace");
    await press(page, "Backspace");
    await press(page, "Backspace");
    await press(page, "Backspace");
    await press(page, "ArrowDown");
    await press(page, "Tab");
    await expect(list(page)).toBeHidden();
    // Picking the un-numbered one numbered it, and it's above the other.
    expect(await numbers(page)).toEqual(["(1)", "(2)"]);
    expect(await refs(page)).toEqual(["(1)"]);
    await keys(page, " ok");
    expect(await shape(page)).toContain(" ok");
  });

  test("Esc keeps the @; emails and notes without equations get no list", async ({ page }) => {
    await openNote(page);
    await keys(page, "@x ");
    await expect(page.locator(".eqlist:visible")).toHaveCount(0);
    await setNote(page, `${eq("a=1")}<p>me</p>`);
    await toEnd(page);
    await keys(page, "@host.com ");
    await expect(page.locator(".eqlist:visible")).toHaveCount(0);
    await keys(page, "@");
    await expect(list(page)).toBeVisible();
    await press(page, "Escape");
    await expect(list(page)).toBeHidden();
    await press(page, "Tab");
    expect((await shape(page)).join("")).toContain("me@host.com @");
    expect(await refs(page)).toEqual([]);
  });

  test("Enter picks; Esc in Full Screen only closes the list", async ({ page }) => {
    await setNote(page, `${eq("a=1")}<p>see</p>`);
    await page.evaluate(() => {
      document.documentElement.requestFullscreen = async () => {};
      window.__horseRun!("view.fullScreen");
    });
    await toEnd(page);
    await keys(page, " @");
    await press(page, "Escape");
    await expect(page.locator(".focusbar")).toBeVisible();
    await keys(page, " @");
    await press(page, "Enter");
    expect(await refs(page)).toEqual(["(1)"]);
  });

  test("Insert ▸ Equation Reference…", async ({ page }) => {
    await openNote(page);
    await page.evaluate(() => window.__horseRun!("insert.reference"));
    await expect(page.getByRole("dialog")).toContainText("There are no equations yet");
    await press(page, "Escape");
    await setNote(page, `${eq("a=1", false)}<p>hi</p>`);
    await toEnd(page);
    await page.evaluate(() => window.__horseRun!("insert.reference"));
    await expect(list(page)).toBeVisible();
    await press(page, "Tab");
    expect(await refs(page)).toEqual(["(1)"]);
    expect(await numbers(page)).toEqual(["(1)"]);
  });

  test("follow their equation; say what happened when it's gone", async ({ page }) => {
    await setNote(page, `<p>see ${ref("k")}</p>${eq("k=1", true, "k")}<p>end</p>`);
    expect(await refs(page)).toEqual(["(1)"]);
    await page.locator(".note").evaluate((el) => {
      (el as NoteElement).editor.commands.insertContentAt(0, { type: "displayMath", attrs: { latex: "z", numbered: true } });
    });
    expect(await refs(page)).toEqual(["(2)"]);
    await page.locator(".eq-ref").hover();
    await expect(page.locator(".eqref-preview")).toBeVisible();
    await page.mouse.move(0, 0);
    await expect(page.locator(".eqref-preview")).toHaveCount(0);

    const selected = () =>
      page.locator(".note").evaluate((el) => {
        const s = (el as NoteElement).editor.state.selection as { node?: { attrs: { latex?: string } } };
        return s.node?.attrs.latex ?? null;
      });
    await page.locator(".eq-ref").click({ modifiers: ["ControlOrMeta"] });
    expect(await selected()).toBe("k=1");
    await toEnd(page);
    await page.locator(".eq-ref").dblclick();
    expect(await selected()).toBe("k=1");
    // Delete the selected equation.
    await press(page, "Backspace");
    expect(await refs(page)).toEqual(["(?)"]);
    await expect(page.locator(".eq-ref")).toHaveAttribute("title", /was deleted/);
    await press(page, "ControlOrMeta+z");
    expect(await refs(page)).toEqual(["(2)"]);
    await page.locator(".math-display").nth(1).locator(".eq-num").click();
    await expect(page.locator(".eq-ref")).toHaveAttribute("title", /isn't numbered/);
  });

  test("copies of an equation get their own id; a cut and pasted one keeps it", async ({ page }) => {
    await setNote(page, `${eq("k=1", true, "k")}<p>see ${ref("k")}</p><p></p>`);
    await toEnd(page);
    await paste(page, { "text/html": `<meta data-pm-slice="0 0 []">${eq("k=1", true, "k")}<p>again ${ref("k")}</p>` });
    const [a, b] = await ids(page);
    expect(a).toBe("k");
    expect(b).not.toBe("k");
    // The old reference stays on the original, the pasted one points at the copy.
    expect(await refs(page)).toEqual(["(1)", "(2)"]);

    // Pasted above the original: the original still keeps its id.
    await setNote(page, `<p></p>${eq("k=1", true, "k")}<p>see ${ref("k")}</p>`);
    await page.locator(".note").evaluate((el) => void (el as NoteElement).editor.commands.focus("start"));
    await paste(page, { "text/html": `<meta data-pm-slice="0 0 []">${eq("k=1", true, "k")}` });
    expect((await ids(page))[1]).toBe("k");
    expect(await refs(page)).toEqual(["(2)"]);

    // Cut, then paste somewhere else.
    await setNote(page, `${eq("k=1", true, "k")}<p>see ${ref("k")}</p><p></p>`);
    await page.locator(".note").evaluate((el) => void (el as NoteElement).editor.commands.deleteRange({ from: 0, to: 1 }));
    await toEnd(page);
    await paste(page, { "text/html": `<meta data-pm-slice="0 0 []">${eq("k=1", true, "k")}` });
    expect(await ids(page)).toEqual(["k"]);
    expect(await refs(page)).toEqual(["(1)"]);
  });
});

test.describe("clipboard", () => {
  test("pasted $ text becomes formulas, money stays money", async ({ page }) => {
    await openNote(page);
    await paste(page, { "text/plain": "It costs $5 and $10. But $x^2$ and \\(y\\).\n$$\nE=mc^2\n$$\n\\[ a+b \\]\nafter" });
    expect(await shape(page)).toEqual([
      "It costs $5 and $10. But ",
      "inlineMath:x^2",
      " and ",
      "inlineMath:y",
      ".",
      "displayMath:E=mc^2",
      "displayMath:a+b",
      "after",
    ]);
  });

  test("a formula pasted into the middle of a line", async ({ page }) => {
    await openNote(page);
    await keys(page, "so  holds");
    for (let i = 0; i < 6; i++) await press(page, "ArrowLeft");
    await paste(page, { "text/plain": "$a<b$" });
    expect(await shape(page)).toEqual(["so ", "inlineMath:a<b", " holds"]);
  });

  test("$ in a web page's text becomes a formula; ⇧ paste and horse's own copies stay as written", async ({ page }) => {
    await openNote(page);
    await paste(page, { "text/html": "<p>area <b>$\\pi r^2$</b></p>" });
    expect(await shape(page)).toEqual(["area ", "inlineMath:\\pi r^2"]);
    await setNote(page, "<p>write $x$ like this</p>");
    expect(await shape(page)).toEqual(["write $x$ like this"]);
  });

  test("Insert ▸ Equation Reference… from inside a formula", async ({ page }) => {
    await openNote(page);
    await openDisplay(page);
    await keys(page, "a=b");
    await page.evaluate(() => window.__horseRun!("insert.reference"));
    await expect(list(page)).toBeVisible();
    await press(page, "Tab");
    expect(await refs(page)).toEqual(["(1)"]);
    expect(await numbers(page)).toEqual(["(1)"]);
  });

  test("copy and paste inside horse keeps formulas; plain text has the LaTeX", async ({ page }) => {
    await setNote(page, `<p>let <span data-type="inline-math" data-latex="x^2"></span> and \\$y$ see ${ref("k")}</p>${eq("k=1", true, "k")}<p></p>`);
    const before = await shape(page);
    const copied = await page.locator(".note").evaluate((el) => {
      const { editor } = el as NoteElement;
      editor.commands.selectAll();
      const { dom, text } = editor.view.serializeForClipboard(editor.state.selection.content());
      return { html: dom.innerHTML, text };
    });
    expect(copied.text).toContain("let $x^2$ and");
    expect(copied.text).toContain("see (1)");
    expect(copied.text).toContain("$$k=1$$");
    expect(copied.html).toContain("(1)</span>");
    await press(page, "Backspace");
    await paste(page, { "text/html": copied.html, "text/plain": copied.text });
    const after = await shape(page);
    expect(after.filter((s) => s !== "")).toEqual(before.filter((s) => s !== ""));
    expect(await numbers(page)).toEqual(["(1)"]);
    expect(await refs(page)).toEqual(["(1)"]);
  });
});

test("300 equations: typing stays quick", async ({ page }) => {
  await openNote(page);
  const times = await page.locator(".note").evaluate((el) => {
    const { editor } = el as NoteElement;
    const content = Array.from({ length: 300 }, (_, i) => [
      { type: "displayMath", attrs: { latex: `a_{${i}}=b`, numbered: true, mathId: `m${i}` } },
      { type: "paragraph", content: [{ type: "text", text: "see " }, { type: "equationRef", attrs: { target: `m${i}` } }] },
    ]).flat();
    editor.commands.setContent({ type: "doc", content: [...content, { type: "paragraph" }] });
    editor.commands.focus("end");
    const time = (n: number, f: () => void) => {
      const start = performance.now();
      for (let i = 0; i < n; i++) f();
      return (performance.now() - start) / n;
    };
    // The state work alone (numbers, ids, decorations), then a whole keystroke on screen.
    const state = time(50, () => void editor.state.apply(editor.state.tr.insertText("x")));
    const full = time(50, () => editor.view.dispatch(editor.state.tr.insertText("x")));
    // Renumbering everything: one added at the top.
    const renumber = time(1, () => editor.commands.insertContentAt(0, { type: "displayMath", attrs: { latex: "z", numbered: true } }));
    return { state, full, renumber };
  });
  console.log("300 equations, ms:", JSON.stringify(times));
  expect(times.state).toBeLessThan(8);
  await expect(page.locator(".eq-ref").last()).toHaveText("(301)");
});

test("a formula too long for its line is drawn smaller, clear of its number", async ({ page }) => {
  await openNote(page);
  await keys(page, "$");
  await keys(page, "$");
  for (let i = 0; i < 7; i++) await page.keyboard.type("abcd+efgh+", { delay: 5 });
  await page.keyboard.press("ControlOrMeta+Shift+n");
  const field = page.locator(".math-display math-field");
  const size = () =>
    field.evaluate((mf) => {
      const drawn = mf.shadowRoot!.querySelector(".ML__latex")!.getBoundingClientRect();
      return { right: drawn.right, left: drawn.left, px: parseFloat(getComputedStyle(mf).fontSize) };
    });
  const line = (await page.locator(".math-display").boundingBox())!;
  const number = (await page.locator(".eq-num").boundingBox())!;
  await expect.poll(async () => (await size()).right).toBeLessThanOrEqual(number.x + 2);
  expect((await size()).left).toBeGreaterThanOrEqual(line.x);
  const small = (await size()).px;
  // Shorter again: back to its normal size.
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("x", { delay: 20 });
  await expect.poll(async () => (await size()).px).toBeGreaterThan(small * 1.2);
});
