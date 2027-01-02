// The structure pane (ROADMAP Milestone 7, step 2): the formula you're in as a
// tree, with the slot you're typing in marked, and the letters the note hasn't
// defined. It only reads the formula; clicking a row selects that part.
import { useLayoutEffect, useRef, type MouseEvent } from "react";
import type { Editor } from "@tiptap/react";
import { rowsOf, type TreeNode } from "../math/structure";
import { noteSymbols } from "../math/symbols";
import type { Letter } from "../math/letters";
import type { MathfieldElement } from "../math/mathlive";
import { Formula } from "./Formula";
import { Pane } from "./Pane";
import { useCaretStructure, type FormulaView } from "./useCaretStructure";
import { useUndefinedLetters } from "./useNoteLetters";
import "./StructurePane.css";
import { keyText } from "../platform";

/** Clicking here must not take the caret out of the page or formula. */
const keepEditorFocus = (e: MouseEvent) => e.preventDefault();

/** More than this and the line stops being something you can take in. */
const LETTERS_SHOWN = 12;

export function StructurePane({ editor, onSymbols }: { editor: Editor; onSymbols: () => void }) {
  const view = useCaretStructure(editor);
  const undefinedLetters = useUndefinedLetters(editor);

  const add = () => {
    for (const { name, latex } of undefinedLetters) noteSymbols.put({ name, latex, meaning: "", value: null, unit: "" });
    onSymbols();
  };

  return (
    <Pane
      name="structure"
      className="app__structure"
      info={view && <span>{view.header}</span>}
      end={<span>read only</span>}
    >
      {view ? (
        <>
          <Tree view={view} />
          <p className="structure__hint">{keyText("space next slot · ⇧space back · ⌘↑ select outward")}</p>
        </>
      ) : (
        <p className="pane__empty">put the caret in a formula to see its parts here.</p>
      )}
      {undefinedLetters.length > 0 && <Undefined letters={undefinedLetters} onAdd={add} />}
    </Pane>
  );
}

/** The class that draws each three-character step of the tree. */
const LINES: Record<string, string> = { "│": "is-down", "├": "is-tee", "└": "is-end", " ": "" };

/** A click on a row: the keyboard stays in (or goes back to) the formula. */
function selectPart(mf: MathfieldElement, [from, to]: [number, number]): void {
  mf.focus();
  if (from === to) mf.position = from;
  else mf.selection = { ranges: [[from, to]], direction: "forward" };
}

function Tree({ view }: { view: FormulaView }) {
  const here = view.chain[view.chain.length - 1];
  const list = useRef<HTMLDivElement>(null);
  // Keep the marked row on screen in a long formula, scrolling only this pane.
  useLayoutEffect(() => {
    const row = list.current?.querySelector<HTMLElement>("[aria-current]");
    const body = list.current?.parentElement;
    if (!row || !body) return;
    const r = row.getBoundingClientRect();
    const b = body.getBoundingClientRect();
    if (r.top < b.top) body.scrollTop -= b.top - r.top;
    else if (r.bottom > b.bottom) body.scrollTop += r.bottom - b.bottom;
    // Across too: as much of the row as fits, starting where its words start.
    const lines = row.querySelector(".structure__lines")?.getBoundingClientRect();
    const end = row.querySelector(".structure__here")?.getBoundingClientRect();
    if (!lines || !end) return;
    const left = body.scrollLeft;
    const over = left + end.right + 8 - b.right;
    body.scrollLeft = Math.max(0, Math.min(over, left + lines.right - b.left - 8));
  });

  return (
    <div className="structure__tree" role="tree" aria-label="Formula parts" ref={list}>
      {rowsOf(view.tree).map(({ prefix, label, node }, i) => (
        <button
          key={i}
          type="button"
          role="treeitem"
          aria-level={prefix.length / 3 + 1}
          aria-current={node === here ? "true" : undefined}
          aria-selected={node === here}
          className="structure__row"
          onMouseDown={keepEditorFocus}
          onClick={() => selectPart(view.mf, node.range)}
        >
          <span className="structure__lines" aria-hidden="true">
            {prefix.match(/.../g)?.map((part, k) => (
              <span key={k} className={LINES[part[0]!]}>
                {part}
              </span>
            ))}
          </span>
          {label && <span className="structure__label">{label}  </span>}
          <Content node={node} />
          {node === here && <span className="structure__here">◂ you are here</span>}
        </button>
      ))}
    </div>
  );
}

function Content({ node }: { node: TreeNode }) {
  if (node.empty) return <span className="structure__empty">empty</span>;
  return node.latex ? <Formula latex={node.latex} /> : null;
}

function Undefined({ letters, onAdd }: { letters: Letter[]; onAdd: () => void }) {
  return (
    <p className="structure__undefined">
      <span>undefined so far:</span>
      {letters.slice(0, LETTERS_SHOWN).map((l) => (
        <Formula key={l.name} latex={l.latex} />
      ))}
      {letters.length > LETTERS_SHOWN && <span>+{letters.length - LETTERS_SHOWN} more</span>}
      <button type="button" className="structure__add" onMouseDown={keepEditorFocus} onClick={onAdd}>
        add to symbols
      </button>
    </p>
  );
}
