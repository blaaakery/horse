// Edit ▸ Find & Replace (⌘F): a bar above the page. Return finds the next
// match, ⇧Return the previous; Esc closes it and clears the highlights.
import type { Editor } from "@tiptap/core";
import { useEffect, useReducer, useRef, useState } from "react";
import { findStep, getFind, replaceAll, replaceCurrent, setFind } from "../editor/find";
import "./FindBar.css";
import { mod } from "../platform";

export function FindBar({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [query, setQuery] = useState(() => {
    // Start with the selected text, like most editors.
    const { from, to, empty } = editor.state.selection;
    return empty ? "" : editor.state.doc.textBetween(from, to, " ").slice(0, 100);
  });
  const [replacement, setReplacement] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const findInput = useRef<HTMLInputElement>(null);

  // Re-search when the words change, and redraw the count when the note changes.
  useEffect(() => setFind(editor, query, caseSensitive), [editor, query, caseSensitive]);
  useEffect(() => {
    editor.on("transaction", redraw);
    return () => void editor.off("transaction", redraw);
  }, [editor]);
  // Leaving clears the highlights.
  useEffect(() => () => setFind(editor, "", false), [editor]);
  useEffect(() => {
    findInput.current?.focus();
    findInput.current?.select();
  }, []);

  const f = getFind(editor.state);
  const status = !query ? "" : f.matches.length === 0 ? "not found" : `${f.current + 1} of ${f.matches.length}`;

  // A replace can leave nothing to find, which turns off the button you just
  // used and would leave the keyboard nowhere.
  const [replaced, setReplaced] = useState(false);
  const replace = (how: (editor: Editor, text: string) => unknown) => {
    how(editor, replacement);
    setReplaced(true);
    if (getFind(editor.state).matches.length === 0) findInput.current?.focus();
  };

  const keys = (e: React.KeyboardEvent) => {
    // Right after a replace, ⌘Z means the replace, not the words in this box.
    if (replaced && e.key.toLowerCase() === "z" && mod(e) && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      editor.commands.undo();
    } else if (e.key.length === 1 && !mod(e)) setReplaced(false);
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      editor.commands.focus();
    }
  };

  return (
    <div className="findbar" role="search" aria-label="Find and replace" onKeyDown={keys}>
      <input
        ref={findInput}
        aria-label="Find"
        placeholder="find"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            findStep(editor, e.shiftKey ? -1 : 1);
          }
        }}
      />
      <button type="button" aria-label="Previous match" onClick={() => findStep(editor, -1)} disabled={f.matches.length === 0}>
        ‹
      </button>
      <button type="button" aria-label="Next match" onClick={() => findStep(editor, 1)} disabled={f.matches.length === 0}>
        ›
      </button>
      <span className="findbar__status" aria-live="polite">
        {status}
      </span>
      <label className="findbar__case">
        <input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} />
        match case
      </label>
      <input
        aria-label="Replace with"
        placeholder="replace with"
        value={replacement}
        onChange={(e) => setReplacement(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            replace(replaceCurrent);
          }
        }}
      />
      <button type="button" onClick={() => replace(replaceCurrent)} disabled={f.matches.length === 0}>
        Replace
      </button>
      <button type="button" onClick={() => replace(replaceAll)} disabled={f.matches.length === 0}>
        Replace All
      </button>
      <button
        type="button"
        aria-label="Close find"
        className="findbar__close"
        onClick={() => {
          onClose();
          editor.commands.focus();
        }}
      >
        ×
      </button>
    </div>
  );
}
