// The Math deck: a dictionary of every symbol and structure you can type in
// Math Mode, with the code to type for each. Click one to put it in the note
// (in the formula you're in, or a new one). Built from spec/commands.json,
// with your own commands on top (YourCommands.tsx).
import { useMemo, useState, useSyncExternalStore, type MouseEvent } from "react";
import { buildDictionary, OWN_SECTION, searchDictionary, type DictionaryEntry } from "../math/dictionary";
import { userCommands } from "../math/userCommands";
import { Formula } from "./Formula";
import { Icon } from "./icons";
import "./MathDictionary.css";
import { YourCommands } from "./YourCommands";

// Pressing a row mustn't take focus from the formula you're typing in.
const keepEditorFocus = (e: MouseEvent) => e.preventDefault();

/** How typing works, beyond single words: shown above the lists. */
const RULES: { keys: string; does: string }[] = [
  { keys: "$", does: "start a formula" },
  { keys: "$$", does: "start a display formula (at the start of a line)" },
  { keys: "x2", does: "a digit after a letter is its exponent: x²" },
  { keys: "^  _", does: "exponent, subscript" },
  { keys: "/", does: "fraction of what's before it" },
  { keys: "Space / Tab", does: "next slot; at the end, leave the formula" },
  { keys: "Enter / Esc", does: "leave the formula" },
];

export function MathDictionary({ onInsert }: { onInsert: (entry: DictionaryEntry) => void }) {
  const own = useSyncExternalStore(userCommands.subscribe, userCommands.getSnapshot);
  // Rebuilt when your commands change (buildDictionary reads them).
  const all = useMemo(() => buildDictionary(), [own]); // eslint-disable-line react-hooks/exhaustive-deps
  const [query, setQuery] = useState("");
  const sections = useMemo(() => searchDictionary(all, query), [all, query]);

  return (
    <div className="dict">
      <label className="dict__find">
        <Icon name="search" />
        <input aria-label="Search math symbols" placeholder="search symbols" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <YourCommands entries={sections.find((s) => s.id === OWN_SECTION)?.entries ?? []} searching={query.trim() !== ""} onInsert={onInsert} />
      {!query && (
        <section className="dict__section" aria-label="Typing rules">
          <h3 className="dict__heading">Typing rules</h3>
          {RULES.map((r) => (
            <div key={r.keys} className="dict__rule">
              <code className="dict__code user-text">{r.keys}</code>
              <span className="dict__name">{r.does}</span>
            </div>
          ))}
        </section>
      )}
      {sections.filter((s) => s.id !== OWN_SECTION).map((s) => (
        <section key={s.id} className="dict__section" aria-label={s.title}>
          <h3 className="dict__heading">
            {s.title} <span className="dict__count">{s.entries.length}</span>
          </h3>
          {!query && <p className="dict__hint">{s.hint}</p>}
          {s.entries.map((e) => (
            <button
              key={e.code}
              type="button"
              className="dict__row"
              title={`Type ${e.code} in Math Mode`}
              onMouseDown={keepEditorFocus}
              onClick={() => onInsert(e)}
            >
              <span className="dict__symbol">
                {/* Empty slots shown as □, so you can see where things go. */}
                <Formula latex={e.latex.replace(/\\placeholder\{\}/g, "\\square")} />
              </span>
              {/* Codes keep their case: "Gamma" gives Γ, "gamma" gives γ. */}
              <code className="dict__code user-text">{e.code}</code>
              <span className="dict__name">{e.name}</span>
            </button>
          ))}
        </section>
      ))}
      {sections.length === 0 && <p className="dict__hint">No symbols match.</p>}
    </div>
  );
}
