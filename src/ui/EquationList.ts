// The list of equations that `@` opens: the same plain list box as the math
// suggestions (SuggestionList.css), with each equation's number and formula.
// Plain DOM, because it's driven by a ProseMirror plugin, outside React.
import { convertLatexToMarkup } from "mathlive";
import "mathlive/static.css";
import type { DisplayEquation } from "../editor/numbering";
import "./SuggestionList.css";

/** More than this is for narrowing by typing, not scrolling. */
const MAX_ROWS = 50;

export class EquationList {
  private readonly box = document.createElement("div");
  private readonly markup = new Map<string, string>();
  private rows: HTMLDivElement[] = [];
  private items: readonly DisplayEquation[] = [];
  private selected = 0;

  constructor(private readonly onPick: (e: DisplayEquation) => void) {
    this.box.className = "suggestions eqlist";
    this.box.setAttribute("role", "listbox");
    this.box.setAttribute("aria-label", "Equations");
    this.box.hidden = true;
    // Clicking the list must not take the caret out of the page.
    this.box.addEventListener("mousedown", (e) => e.preventDefault());
    document.body.append(this.box);
  }

  get open(): boolean {
    return !this.box.hidden;
  }

  show(all: readonly DisplayEquation[], caret: { left: number; top: number; bottom: number }, typedAt: boolean): void {
    const items = all.slice(0, MAX_ROWS);
    // Keep the same equation selected while the list narrows.
    const was = this.items[this.selected]?.pos;
    const same = items.length === this.items.length && items.every((e, i) => e === this.items[i]);
    if (!same || !this.open) {
      this.items = items;
      this.draw(all.length - items.length, typedAt);
      this.select(Math.max(0, items.findIndex((e) => e.pos === was)));
    }
    this.box.hidden = false;
    const gap = 2;
    const below = caret.bottom + gap;
    const height = this.box.offsetHeight;
    const top = below + height > window.innerHeight ? caret.top - gap - height : below;
    this.box.style.left = `${Math.max(4, Math.min(caret.left, window.innerWidth - this.box.offsetWidth - 4))}px`;
    this.box.style.top = `${Math.max(4, top)}px`;
  }

  private draw(more: number, typedAt: boolean): void {
    this.box.replaceChildren();
    this.rows = this.items.map((e) => {
      const row = document.createElement("div");
      row.className = "suggestions__row";
      row.setAttribute("role", "option");
      const number = document.createElement("span");
      number.className = "eqlist__number";
      number.textContent = e.n === null ? "" : `(${e.n})`;
      const formula = document.createElement("span");
      formula.className = "eqlist__formula user-text";
      let html = this.markup.get(e.latex);
      if (html === undefined) this.markup.set(e.latex, (html = convertLatexToMarkup(e.latex)));
      formula.innerHTML = html;
      const hint = document.createElement("span");
      hint.className = "suggestions__hint";
      row.append(number, formula, hint);
      row.addEventListener("click", () => this.onPick(e));
      this.box.append(row);
      return row;
    });
    const foot = document.createElement("div");
    foot.className = "suggestions__foot";
    const keys = `↑↓ select · Tab insert · Esc ${typedAt ? "keep @" : "close"}`;
    foot.textContent = more > 0 ? `${more} more, type to narrow · ${keys}` : keys;
    this.box.append(foot);
  }

  private select(index: number): void {
    this.selected = index;
    this.rows.forEach((row, i) => {
      row.setAttribute("aria-selected", String(i === index));
      (row.lastChild as HTMLElement).textContent = i === index ? "Tab" : "";
      if (i === index) row.scrollIntoView({ block: "nearest" });
    });
  }

  move(step: 1 | -1): void {
    this.select((this.selected + step + this.items.length) % this.items.length);
  }

  pick(): void {
    const e = this.items[this.selected];
    if (e) this.onPick(e);
  }

  hide(): void {
    this.box.hidden = true;
    this.items = [];
  }

  destroy(): void {
    this.box.remove();
  }
}
