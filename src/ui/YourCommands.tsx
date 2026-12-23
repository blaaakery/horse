// "Your commands", at the top of the Math deck: the words you made, a form to
// add or change one, and "Make a command from this formula", the fast path.
// Removing one can be undone until you do the next thing here.
import { useState, type MouseEvent } from "react";
import type { DictionaryEntry } from "../math/dictionary";
import { currentFormula, lastMathField } from "../math/lastFormula";
import { userCommands, type UserCommand } from "../math/userCommands";
import { checkDraft, CommandForm, type Draft } from "./CommandForm";
import { Formula } from "./Formula";
import "./YourCommands.css";

const keepEditorFocus = (e: MouseEvent) => e.preventDefault();

/** A half-written command survives switching decks (the deck unmounts when you do). */
let keptDraft: Draft | null = null;

interface Props {
  entries: DictionaryEntry[];
  /** While searching, only the matches show. */
  searching: boolean;
  onInsert: (entry: DictionaryEntry) => void;
}

export function YourCommands({ entries, searching, onInsert }: Props) {
  const [draft, setDraftState] = useState<Draft | null>(keptDraft);
  const [removed, setRemoved] = useState<{ command: UserCommand; index: number } | null>(null);
  const [hint, setHint] = useState("");

  const setDraft = (next: Draft | null) => {
    keptDraft = next;
    setDraftState(next);
  };
  /** Any new action ends the chance to undo, and clears the last hint. */
  const next = () => {
    setRemoved(null);
    setHint("");
  };
  const open = (d: Draft) => {
    next();
    setDraft(d);
  };
  const close = () => {
    setDraft(null);
    // Back to where you were writing, once the form (and its math field) is gone.
    const back = lastMathField();
    setTimeout(() => back?.focus());
  };

  const fromFormula = () => {
    const latex = currentFormula();
    next();
    if (latex === null) return setHint("Put the cursor in a formula first, then press this.");
    setDraft({ editing: null, code: "", name: "", latex });
  };
  const save = () => {
    if (!draft || !checkDraft(draft).ready) return;
    const { code, latex, editing } = draft;
    userCommands.put({ code, latex, name: draft.name.trim() || code }, editing ?? undefined);
    close();
  };
  const edit = (code: string) => {
    const c = userCommands.getSnapshot().find((x) => x.code === code);
    if (c) open({ editing: c.code, ...c });
  };
  const remove = (code: string) => {
    const command = userCommands.getSnapshot().find((x) => x.code === code);
    if (!command) return;
    next();
    if (draft?.editing === code) setDraft(null);
    setRemoved({ command, index: userCommands.remove(code) });
  };
  const undo = () => {
    if (removed) userCommands.insertAt(removed.index, removed.command);
    next();
  };

  if (searching && entries.length === 0) return null;
  return (
    <section className="dict__section yc" aria-label="Your commands">
      <h3 className="dict__heading">
        Your commands <span className="dict__count">{entries.length}</span>
      </h3>
      {!searching && !draft && (
        <>
          {entries.length === 0 && <p className="dict__hint">Make a word that inserts your own formula.</p>}
          <button type="button" className="yc__button yc__button--wide" onMouseDown={keepEditorFocus} onClick={fromFormula}>
            Make a command from this formula
          </button>
          <button
            type="button"
            className="yc__button yc__button--wide"
            onClick={() => open({ editing: null, code: "", name: "", latex: "" })}
          >
            New command
          </button>
        </>
      )}
      {hint && (
        <p className="yc__note" role="status">
          {hint}
        </p>
      )}
      {/* The key makes a fresh form (and math field) for each command. */}
      {draft && <CommandForm key={draft.editing ?? ""} draft={draft} onChange={setDraft} onSave={save} onCancel={close} />}
      {removed && (
        <p className="yc__removed" role="status">
          <span>
            Removed <span className="user-text">{removed.command.code}</span>.
          </span>
          <button type="button" className="yc__link" onMouseDown={keepEditorFocus} onClick={undo}>
            Undo
          </button>
        </p>
      )}
      {entries.map((e) => (
        <div key={e.code} className="yc__item">
          <button
            type="button"
            className="yc__insert"
            title={`Type ${e.code} in Math Mode`}
            onMouseDown={keepEditorFocus}
            onClick={() => {
              next();
              onInsert(e);
            }}
          >
            <code className="dict__code user-text">{e.code}</code>
            <span className="dict__name user-text">{e.name}</span>
            <span className="yc__formula">
              <Formula latex={e.latex.replace(/\\placeholder\{\}/g, "\\square")} />
            </span>
          </button>
          <span className="yc__tools">
            <button type="button" className="yc__link" aria-label={`Change ${e.code}`} onClick={() => edit(e.code)}>
              Edit
            </button>
            <button type="button" className="yc__link" aria-label={`Remove ${e.code}`} onClick={() => remove(e.code)}>
              Remove
            </button>
          </span>
        </div>
      ))}
    </section>
  );
}
