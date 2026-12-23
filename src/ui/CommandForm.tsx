// The form for one of your own commands, inline in the Math deck (never a
// modal): the word you'll type, a name, and what it inserts, written in a real
// math field that behaves like the ones on the page. An empty box in that field
// becomes a slot.
import { useEffect, useRef, type FormEvent, type KeyboardEvent } from "react";
import { NOT_A_SOURCE } from "../math/lastFormula";
import { attachMathInput, type MathInput } from "../math/mathInput";
import { createMathField, type MathfieldElement } from "../math/mathlive";
import { PLACEHOLDER } from "../math/slots";
import { checkCode, countSlots, liveTriggers, MAX_CODE } from "../math/userCommands";

// MathLive swallows a box when you type right after it. An empty group behind
// the box stops that in this field; it's taken off again before saving.
const guardBoxes = (latex: string) => latex.replace(/\\placeholder\{\}(?!\{\})/g, "\\placeholder{}{}");
const unguardBoxes = (latex: string) => latex.replace(/(\\placeholder\{\})\{\}/g, "$1");

export interface Draft {
  /** The code of the command being changed, or null for a new one. */
  editing: string | null;
  code: string;
  name: string;
  latex: string;
}

interface Props {
  draft: Draft;
  onChange: (draft: Draft) => void;
  onSave: () => void;
  onCancel: () => void;
}

/** Why the draft can't be saved yet, and anything worth knowing about its code. */
export function checkDraft(draft: Draft) {
  const others = liveTriggers().filter((t) => !(t.own && t.trigger === draft.editing));
  const { problem, warning } = draft.code ? checkCode(draft.code, others) : { problem: null, warning: null };
  const empty = draft.latex.split(PLACEHOLDER).join("").trim() === "";
  return { problem, warning, ready: draft.code !== "" && problem === null && !empty };
}

export function CommandForm({ draft, onChange, onSave, onCancel }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const code = useRef<HTMLInputElement>(null);
  const save = useRef<HTMLButtonElement>(null);
  const name = useRef<HTMLInputElement>(null);
  const field = useRef<{ mf: MathfieldElement; input: MathInput } | null>(null);
  // The math field is made once, outside React, so it reads the newest props through this.
  const latest = useRef({ draft, onChange, onSave });
  useEffect(() => {
    latest.current = { draft, onChange, onSave };
  });

  /** An empty box at the caret, or in place of what's selected. */
  const addBox = () => {
    const f = field.current;
    if (!f) return;
    f.mf.focus();
    f.mf.insert(guardBoxes(PLACEHOLDER), { insertionMode: "replaceSelection", selectionMode: "after", format: "latex" });
    f.input.replaced();
    latest.current.onChange({ ...latest.current.draft, latex: unguardBoxes(f.mf.value) });
  };

  useEffect(() => {
    const mf = createMathField(guardBoxes(latest.current.draft.latex));
    mf.setAttribute("aria-label", "What it inserts");
    const input = attachMathInput(mf, {
      changed: () => latest.current.onChange({ ...latest.current.draft, latex: unguardBoxes(mf.value) }),
      // Esc and arrows past the ends move on through the form, like Tab.
      leave: () => save.current?.focus(),
      moveOut: (way) => (way === "forward" ? save.current?.focus() : name.current?.focus()),
      enter: () => latest.current.onSave(),
      toggleMode: () => undefined,
      backspaceAtStart: () => undefined,
      spaceAtEnd: () => false,
      key: (e) => {
        if (e.key !== "?" || e.metaKey || e.ctrlKey) return false;
        addBox();
        return true;
      },
    });
    field.current = { mf, input };
    host.current?.append(mf);
    code.current?.focus();
    return () => {
      input.destroy();
      mf.remove();
      field.current = null;
    };
  }, []);

  const { problem, warning, ready } = checkDraft(draft);
  const slots = countSlots(draft.latex);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave();
  };
  const escape = (e: KeyboardEvent) => {
    // Esc inside the math field is the field's own (it closes suggestions, then moves on).
    if (e.key !== "Escape" || (e.target as HTMLElement).tagName === "MATH-FIELD") return;
    e.stopPropagation();
    onCancel();
  };

  return (
    <form className="yc__form" aria-label={draft.editing ? "Change command" : "New command"} onSubmit={submit} onKeyDown={escape}>
      <label className="yc__row">
        <span>Type</span>
        <input
          ref={code}
          className="yc__input yc__input--code user-text"
          aria-label="Word to type"
          aria-describedby="yc-note"
          value={draft.code}
          maxLength={MAX_CODE}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="kepler"
          onChange={(e) => onChange({ ...draft, code: e.target.value })}
        />
      </label>
      <label className="yc__row">
        <span>Name</span>
        <input
          ref={name}
          className="yc__input user-text"
          aria-label="Command name"
          value={draft.name}
          autoComplete="off"
          placeholder={draft.code || "third law"}
          onChange={(e) => onChange({ ...draft, name: e.target.value })}
        />
      </label>
      <p id="yc-note" className={problem ? "yc__note yc__note--problem" : "yc__note"} aria-live="polite">
        {problem ?? warning}
      </p>
      <div className="yc__label">Inserts</div>
      <div ref={host} className="yc__field" {...{ [NOT_A_SOURCE]: "" }} />
      <div className="yc__row yc__row--box">
        <button type="button" className="yc__button" onMouseDown={(e) => e.preventDefault()} onClick={addBox}>
          Add a box
        </button>
        <span className="yc__note">
          {slots === 0 ? "Or type ?. Select a letter first to swap it for a box." : `${slots} ${slots === 1 ? "box" : "boxes"} to fill in.`}
        </span>
      </div>
      <div className="yc__row yc__row--end">
        <button type="button" className="yc__button" onClick={onCancel}>
          Cancel
        </button>
        <button ref={save} type="submit" className="yc__button yc__button--main" disabled={!ready}>
          Save
        </button>
      </div>
    </form>
  );
}
