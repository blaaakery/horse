// The Symbols deck: what each letter in the note means, and its value. The
// list is saved in the note; the scratch pane works with the values. Under it,
// a shelf of physics and astronomy constants to add with one click.
import { useState, useSyncExternalStore, type FormEvent, type KeyboardEvent, type MouseEvent } from "react";
import type { Editor } from "@tiptap/react";
import { CONSTANTS, searchConstants, withConstant, type Constant } from "../math/constants";
import { parseLetter } from "../math/letters";
import { formatValue, parseValue } from "../math/symbolValue";
import { noteSymbols, type NoteSymbol } from "../math/symbols";
import { Formula } from "./Formula";
import { firstUse } from "./useNoteLetters";
import "./SymbolsDeck.css";

/** Clicking here must not take the caret out of the page or formula. */
const keepEditorFocus = (e: MouseEvent) => e.preventDefault();

export function SymbolsDeck({ editor }: { editor: Editor }) {
  const symbols = useSyncExternalStore(noteSymbols.subscribe, noteSymbols.getSnapshot);
  // Remove is one click, so the last one removed can be put back.
  const [removed, setRemoved] = useState<NoteSymbol | null>(null);

  const jump = (name: string) => {
    const pos = firstUse(editor.state.doc, name);
    if (pos !== null) editor.chain().setNodeSelection(pos).focus().scrollIntoView().run();
  };
  const remove = (s: NoteSymbol) => {
    noteSymbols.remove(s.name);
    setRemoved(s);
  };

  return (
    <div className="symbols">
      {symbols.length === 0 && <p className="symbols__none">No symbols yet. Add a letter, or pick a constant.</p>}
      <ul className="symbols__list">
        {symbols.map((s) => (
          <Row key={s.name} symbol={s} onJump={() => jump(s.name)} onRemove={() => remove(s)} />
        ))}
      </ul>
      {removed && !symbols.some((s) => s.name === removed.name) && (
        <p className="symbols__removed">
          removed <Formula latex={removed.latex} />
          <button type="button" className="symbols__button" onMouseDown={keepEditorFocus} onClick={() => noteSymbols.put(removed)}>
            Undo
          </button>
        </p>
      )}
      <AddLetter />
      <Shelf symbols={symbols} />
    </div>
  );
}

/** Enter keeps what's typed and hands the keyboard back to the box's row. */
const doneOnEnter = (e: KeyboardEvent<HTMLInputElement>) => {
  if (e.key === "Enter") e.currentTarget.blur();
};

function Row({ symbol, onJump, onRemove }: { symbol: NoteSymbol; onJump: () => void; onRemove: () => void }) {
  const called = symbol.name;
  return (
    <li className="symbols__row">
      <button
        type="button"
        className="symbols__letter"
        title="Go to where it's first used"
        aria-label={`Go to first use of ${called}`}
        onClick={onJump}
      >
        <Formula latex={symbol.latex} />
      </button>
      <input
        className="symbols__input symbols__meaning"
        aria-label={`Meaning of ${called}`}
        placeholder="meaning"
        value={symbol.meaning}
        onChange={(e) => noteSymbols.put({ ...symbol, meaning: e.target.value })}
        onKeyDown={doneOnEnter}
      />
      <button type="button" className="symbols__remove" aria-label={`Remove ${called}`} title="Remove" onClick={onRemove}>
        ×
      </button>
      <ValueInput symbol={symbol} />
      <input
        className="symbols__input symbols__unit"
        aria-label={`Unit of ${called}`}
        placeholder="unit"
        value={symbol.unit}
        onChange={(e) => noteSymbols.put({ ...symbol, unit: e.target.value })}
        onKeyDown={doneOnEnter}
      />
    </li>
  );
}

function ValueInput({ symbol }: { symbol: NoteSymbol }) {
  // What's in the box while you type, and the value it had before you started.
  const [draft, setDraft] = useState<{ text: string; before: number | null } | null>(null);
  const bad = draft !== null && parseValue(draft.text) === undefined;
  return (
    <>
      <input
        className="symbols__input symbols__value"
        aria-label={`Value of ${symbol.name}`}
        aria-invalid={bad}
        placeholder="value"
        value={draft?.text ?? formatValue(symbol.value)}
        onChange={(e) => {
          const text = e.target.value;
          const value = parseValue(text);
          setDraft({ text, before: draft ? draft.before : symbol.value });
          if (value !== undefined) noteSymbols.put({ ...symbol, value });
        }}
        onBlur={() => {
          if (!draft) return;
          // Not a number: keep the old value, and leave the text to be fixed.
          if (parseValue(draft.text) === undefined) noteSymbols.put({ ...symbol, value: draft.before });
          else setDraft(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" && draft) {
            noteSymbols.put({ ...symbol, value: draft.before });
            setDraft(null);
          } else doneOnEnter(e);
        }}
      />
      {bad && (
        <span className="symbols__error" role="status">
          Not a number yet. Try 6.674e-11.
        </span>
      )}
    </>
  );
}

function AddLetter() {
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState("");
  const add = (e: FormEvent) => {
    e.preventDefault();
    const letter = parseLetter(typed);
    if (!letter) return setProblem("Type one letter, like m, v_0 or theta.");
    if (noteSymbols.find(letter.name)) return setProblem("It's already in the list.");
    noteSymbols.put({ ...letter, meaning: "", value: null, unit: "" });
    setTyped("");
    setProblem("");
  };
  return (
    <form className="symbols__add" onSubmit={add}>
      <input
        className="symbols__input"
        aria-label="New letter"
        placeholder="letter, like v_0"
        value={typed}
        onChange={(e) => {
          setTyped(e.target.value);
          setProblem("");
        }}
      />
      <button type="submit" className="symbols__button">
        Add
      </button>
      {problem && (
        <span className="symbols__error" role="status">
          {problem}
        </span>
      )}
    </form>
  );
}

function Shelf({ symbols }: { symbols: readonly NoteSymbol[] }) {
  const [query, setQuery] = useState("");
  const found = query ? searchConstants(query) : CONSTANTS;
  const pick = (c: Constant) => {
    const next = withConstant(noteSymbols.find(c.name), c);
    if (next) noteSymbols.put(next);
  };
  return (
    <section aria-label="Constants">
      <h3 className="symbols__heading">Constants</h3>
      <input
        className="symbols__input"
        aria-label="Search constants"
        placeholder="search, like sun"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <ul className="symbols__shelf">
        {found.map((c) => {
          const mine = symbols.find((s) => s.name === c.name);
          const taken = mine !== undefined && mine.value !== null;
          return (
            <li key={c.name}>
              <button
                type="button"
                className="symbols__constant"
                aria-label={taken ? `${c.meaning}, ${c.name} is already in this note` : `Add ${c.meaning}`}
                disabled={taken}
                onMouseDown={keepEditorFocus}
                onClick={() => pick(c)}
              >
                <span className="symbols__symbol">
                  <Formula latex={c.latex} />
                </span>
                <span className="symbols__about">
                  <span>{c.meaning}</span>
                  <span className="symbols__number user-text">
                    {formatValue(c.value)} {c.unit}
                  </span>
                </span>
                <span className="symbols__state">{taken ? "in note" : "+"}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {found.length === 0 && <p className="symbols__none">No constant matches.</p>}
    </section>
  );
}
