// Focus mode's small floating toolbar (design/mockups/Focus.dc.html): exit,
// Math Mode, the opt-in timer (time left), and words written this session.
// Everything else is hidden so only the page is left.
import { useEffect, type MouseEvent } from "react";
import type { Editor } from "@tiptap/core";
import type { Mode } from "../editor/mathMode";
import { formatCount } from "../editor/stats";
import { useMathLock } from "../editor/useMathMode";
import { sessionWords } from "./focusTimer";
import { TimerControl } from "./TimerControl";
import "./FocusBar.css";

// Clicking the bar mustn't take the caret out of the page.
const keepEditorFocus = (e: MouseEvent) => e.preventDefault();

interface Props {
  editor: Editor;
  mode: Mode;
  /** The note's word count now, and when focus mode started. */
  words: number;
  wordsAtStart: number;
  dim: boolean;
  onDim: (dim: boolean) => void;
  onExit: () => void;
}

export function FocusBar({ editor, mode, words, wordsAtStart, dim, onDim, onExit }: Props) {
  // The Math Mode button is the math lock, as on the main toolbar (D-030).
  const locked = useMathLock(editor);
  // Esc in Text Mode leaves focus mode. In Math Mode, Esc leaves the formula
  // first (the field stops that Esc from reaching here), and dialogs keep theirs.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || mode === "math") return;
      onExit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, onExit]);

  const written = sessionWords(words, wordsAtStart);

  return (
    <div className="focusbar" role="toolbar" aria-label="Full Screen" onMouseDown={keepEditorFocus}>
      <span className="focusbar__title">Full Screen</span>
      <button type="button" className="focusbar__btn" aria-label="Exit Full Screen" title="Exit Full Screen (Esc)" onClick={onExit}>
        ×
      </button>
      <span className="focusbar__sep" />
      <button
        type="button"
        className="focusbar__btn"
        aria-pressed={locked}
        title="Keep Math Mode On"
        onClick={() => editor.commands.toggleMathLock()}
      >
        <span className="user-text">Σ</span> Math Mode
      </button>
      <span className="focusbar__sep" />
      <TimerControl />
      <span className="focusbar__sep" />
      <span className="focusbar__words" aria-live="polite">
        {formatCount(written, "word", "words")} this session
      </span>
      <span className="focusbar__sep" />
      <label className="focusbar__dim" title="Fade the paragraphs before the one you're writing">
        <input type="checkbox" checked={dim} onChange={(e) => onDim(e.target.checked)} />
        dim earlier
      </label>
    </div>
  );
}
