// The Math Mode suggestion list (DESIGN.md "Math visuals"; mockup Main.dc.html):
// a plain square list box under the typed letters, best match selected,
// with a key-hint footer.
//
// Plain DOM, not React: math fields are ProseMirror node views, which live
// outside React. There's only ever one focused field, so one shared list.
import { convertLatexToMarkup } from "mathlive";
import "mathlive/static.css";
import type { Trigger } from "../math/commands";
import type { SuggestionView } from "../math/mathAutocomplete";
import "./SuggestionList.css";

/** A small picture of what a command inserts: empty slots drawn as □. */
function preview(t: Trigger): string {
  return convertLatexToMarkup(t.latex.replace(/\\placeholder\{\}/g, "\\square"));
}

class SuggestionList implements SuggestionView {
  private readonly box = document.createElement("div");
  private readonly mark = document.createElement("div");
  private rows: HTMLDivElement[] = [];
  private items: readonly Trigger[] = [];
  private anchor: (() => DOMRect) | null = null;

  constructor() {
    this.box.className = "suggestions";
    this.box.setAttribute("role", "listbox");
    this.box.setAttribute("aria-label", "Math suggestions");
    this.box.hidden = true;
    // Clicking the list must not take focus away from the math field.
    this.box.addEventListener("mousedown", (e) => e.preventDefault());
    this.mark.className = "suggestions-run";
    this.mark.hidden = true;
    document.body.append(this.mark, this.box);
    window.addEventListener("scroll", () => this.place(), true);
    window.addEventListener("resize", () => this.place());
  }

  show(items: readonly Trigger[], selected: number, anchor: () => DOMRect, onPick: (index: number) => void): void {
    this.items = items;
    this.anchor = anchor;
    this.box.replaceChildren();
    this.rows = items.map((t, i) => {
      const row = document.createElement("div");
      row.className = "suggestions__row";
      row.setAttribute("role", "option");
      const sym = document.createElement("span");
      sym.className = "suggestions__sym";
      sym.innerHTML = preview(t);
      const name = document.createElement("span");
      name.className = "suggestions__name";
      name.textContent = t.name;
      const hint = document.createElement("span");
      hint.className = "suggestions__hint";
      row.append(sym, name, hint);
      row.addEventListener("click", () => onPick(i));
      this.box.append(row);
      return row;
    });
    const foot = document.createElement("div");
    foot.className = "suggestions__foot";
    foot.textContent = "↑↓ select · Tab insert · Esc keep letters";
    this.box.append(foot);
    this.box.hidden = false;
    this.mark.hidden = false;
    this.select(selected);
    this.place();
  }

  select(index: number): void {
    this.rows.forEach((row, i) => {
      const on = i === index;
      row.setAttribute("aria-selected", String(on));
      // The selected row says which key inserts it; the others show their word.
      (row.lastChild as HTMLElement).textContent = on ? "Tab" : this.items[i].trigger;
      if (on) row.scrollIntoView({ block: "nearest" });
    });
  }

  hide(): void {
    this.box.hidden = true;
    this.mark.hidden = true;
    this.anchor = null;
  }

  /** Put the list under the typed letters (or above, near the window's bottom). */
  private place(): void {
    if (!this.anchor || this.box.hidden) return;
    const run = this.anchor();
    Object.assign(this.mark.style, {
      left: `${run.left}px`,
      top: `${run.top}px`,
      width: `${run.width}px`,
      height: `${run.height}px`,
    });
    const gap = 2;
    const height = this.box.offsetHeight;
    const below = run.bottom + gap;
    const top = below + height > window.innerHeight ? run.top - gap - height : below;
    const left = Math.min(run.left, window.innerWidth - this.box.offsetWidth - 4);
    this.box.style.left = `${Math.max(4, left)}px`;
    this.box.style.top = `${Math.max(4, top)}px`;
  }
}

let shared: SuggestionList | null = null;

/** The one suggestion list, created the first time it's needed. */
export function suggestionList(): SuggestionView {
  shared ??= new SuggestionList();
  return shared;
}
