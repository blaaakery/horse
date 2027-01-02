// The scratch pane (ROADMAP Milestone 7, step 3): a calculator that types like
// the page. Each line is a real math field (the same input code, mathInput.ts);
// the working out is in src/scratch/. This file is only the pane.
import type { Editor } from "@tiptap/react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import { copyText } from "../app/clipboard";
import type { ActiveMathField } from "../editor/mathMode";
import { attachMathInput, type MathInput } from "../math/mathInput";
import { createMathField, focusMathField, type MathfieldElement } from "../math/mathlive";
import { noteSymbols } from "../math/symbols";
import { putFormula, putGraph } from "../scratch/page";
import { scratch, type Line } from "../scratch/scratch";
import type { Result } from "../scratch/sheet";
import { Pane } from "./Pane";
import { ScratchGraph } from "./ScratchGraph";
import "./ScratchPane.css";
import { keyText, onlyMod } from "../platform";

/** Clicking a button here leaves the caret where it is. */
const keepFocus = (e: MouseEvent) => e.preventDefault();

/** The last focus request carried out, so showing the pane again doesn't grab the keyboard. */
let handled = 0;

export function ScratchPane({ editor }: { editor: Editor }) {
  const { lines, request, cleared } = useSyncExternalStore(scratch.subscribe, scratch.getSnapshot);
  const symbols = useSyncExternalStore(noteSymbols.subscribe, noteSymbols.getSnapshot);
  const back = useBackToPage(editor);

  const end = (
    <>
      {cleared ? (
        <button type="button" className="scratch__button" onMouseDown={keepFocus} onClick={() => scratch.undoClear()}>
          Undo clear
        </button>
      ) : (
        lines.some((l) => l.latex !== "") && (
          <button type="button" className="scratch__button" onMouseDown={keepFocus} onClick={() => scratch.clear()}>
            Clear
          </button>
        )
      )}
      <span>not saved</span>
    </>
  );

  return (
    <Pane name="scratch" className="app__scratch" info={<span>math input, same as the page</span>} end={end}>
      <div className="scratch">
        {lines.map((line, i) => (
          <ScratchLine key={line.id} editor={editor} line={line} index={i} lines={lines} symbols={symbols} request={request} back={back} />
        ))}
        <p className="scratch__hint">
          {keyText("Return works a line out · Tab moves between slots, like on the page · ⌘↵ puts a line on the page · try ")}<span className="user-text">G = 6.674e-11</span> or plot
        </p>
      </div>
    </Pane>
  );
}

/** Esc and ⌘M go back to where you were on the page: the formula you were in, or the text caret. */
function useBackToPage(editor: Editor): () => void {
  const formula = useRef<MathfieldElement | null>(null);
  useEffect(() => {
    const remember = (e: FocusEvent) => {
      const t = e.target as HTMLElement;
      if (editor.isDestroyed || !editor.view.dom.contains(t)) return;
      formula.current = t.tagName === "MATH-FIELD" ? (t as MathfieldElement) : null;
    };
    document.addEventListener("focusin", remember);
    return () => document.removeEventListener("focusin", remember);
  }, [editor]);
  return () => {
    if (formula.current?.isConnected) formula.current.focus();
    else editor.commands.focus();
  };
}

/** A digit after "plot", or after the e of 6.674e-11, is not an exponent. */
function digitIsExponent(mf: MathfieldElement): boolean {
  const before = mf.getValue(0, mf.position, "latex");
  return !/(\d\.?e|plot)$/.test(before.replace(/\s/g, ""));
}

interface LineProps {
  editor: Editor;
  line: Line;
  index: number;
  lines: readonly Line[];
  symbols: unknown;
  request: ReturnType<typeof scratch.getSnapshot>["request"];
  back: () => void;
}

function ScratchLine({ editor, line, index, lines, symbols, request, back }: LineProps) {
  const host = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const field = useRef<{ mf: MathfieldElement; input: MathInput } | null>(null);
  const [copied, setCopied] = useState(false);

  // While a line differs from what was last worked out, show a dim answer if it already works.
  const above = lines
    .slice(0, index)
    .map((l) => l.latex)
    .join("\n");
  const fresh = line.shown?.latex === line.latex;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const before = useMemo(() => (fresh ? null : scratch.sheetAbove(index)), [fresh, index, above, symbols]);
  const preview = useMemo(() => {
    if (!before || /p\s*l\s*o\s*t/.test(line.latex)) return null;
    const r = before.clone().run(line.latex, line.fromPage);
    return r.kind === "value" ? r : null;
  }, [before, line.latex, line.fromPage]);
  const result: Result | null = fresh ? line.shown!.result : preview;

  /** The line and its answer as one formula. */
  const formula = (): string => {
    const source = line.latex.replace(/(=|\\ne)\s*$/, (m) => (m.startsWith("=") ? "" : "!"));
    if (result?.kind !== "value") return source;
    // "… in km/s" has done its job once the answer is written in km/s.
    return `${source.replace(/(\\in|in)\s*\\left\..*\\right\.\s*$/, "")}=${result.latex}`;
  };
  const toPage = () => {
    if (result?.kind === "plot") {
      if (result.plot.graph) putGraph(editor, result.plot.graph);
    } else if (line.latex.trim() !== "") putFormula(editor, formula());
  };
  const copy = () => {
    if (result?.kind !== "value") return;
    copyText(result.text)
      .then(() => setCopied(true))
      .catch((err: unknown) => console.error("Copying failed", err));
  };
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);

  // The field's callbacks are made once, so they reach this render through a ref.
  const latest = useRef({ back, toPage, copy, hasTools: false });
  useEffect(() => {
    latest.current = { back, toPage, copy, hasTools: Boolean(result && result.kind !== "error" && result.kind !== "empty") };
  });

  useEffect(() => {
    const id = line.id;
    const mf = createMathField(scratch.getSnapshot().lines.find((l) => l.id === id)?.latex ?? "");
    mf.setAttribute("aria-label", "Scratch line");
    host.current!.append(mf);
    const modes = editor.storage.inlineMath.modes;
    const active: ActiveMathField = {
      kind: "scratch",
      mf,
      pos: () => undefined,
      leave: () => latest.current.back(),
      command: (name) => void mf.executeCommand(name),
      insert: (trigger) => input.autocomplete.insertAtCaret(trigger),
      latex: () => mf.getValue("latex"),
    };
    const input = attachMathInput(mf, {
      changed: () => scratch.setLatex(id, mf.value),
      caretMoved: () => modes.caretMoved(active),
      leave: () => latest.current.back(),
      moveOut: (way) => void scratch.move(id, way === "forward" ? 1 : -1),
      enter: () => scratch.enter(id),
      toggleMode: () => latest.current.back(),
      backspaceAtStart() {
        if (mf.value.trim() === "") scratch.remove(id);
      },
      spaceAtEnd: () => false,
      digitIsExponent: () => digitIsExponent(mf),
      key(e) {
        // "plot k/r": the fraction takes k, not the word "plot" as well.
        if (e.key === "/" && mf.position > 4 && /^plot/.test(mf.getValue(0, 4, "latex"))) {
          if (/^[A-Za-z0-9. ]+$/.test(mf.getValue(4, mf.position, "latex").replace(/\\[A-Za-z]+/g, "a"))) {
            mf.selection = { ranges: [[4, mf.position]], direction: "forward" };
          }
          return false;
        }
        const command = onlyMod(e);
        if (command && !e.shiftKey && e.key === "Enter") {
          latest.current.toPage();
          return true;
        }
        // Not ⇧⌘C: the menu's Copy as LaTeX has that.
        if (e.altKey && !e.metaKey && !e.ctrlKey && e.key === "Enter") {
          latest.current.copy();
          return true;
        }
        // Tab past the end of the formula reaches the line's buttons.
        const atEnd = mf.position === mf.lastOffset && (mf.getElementInfo(mf.position)?.depth ?? 0) <= 1;
        const button = row.current?.querySelector<HTMLButtonElement>(".scratch__plot button, .scratch__tools button");
        if (e.key === "Tab" && !e.shiftKey && !command && atEnd && latest.current.hasTools && button) {
          button.focus();
          return true;
        }
        return false;
      },
    });
    mf.addEventListener("focus", () => modes.enter(active));
    mf.addEventListener("blur", () => modes.exit(active));
    field.current = { mf, input };
    return () => {
      input.destroy();
      modes.exit(active);
      mf.remove();
      field.current = null;
    };
  }, [editor, line.id]);

  // The line can change from outside the field ("undo clear").
  useEffect(() => {
    const f = field.current;
    if (f && f.mf.value !== line.latex) {
      f.mf.setValue(line.latex, { silenceNotifications: true });
      f.input.replaced();
    }
  }, [line.latex]);

  useEffect(() => {
    if (!request || request.id !== line.id || request.n <= handled) return;
    let tries = 0;
    let frame = 0;
    const attempt = () => {
      const mf = field.current?.mf;
      if (mf && request.focus) {
        focusMathField(mf, request.at);
        if (!mf.hasFocus() && ++tries < 30) {
          frame = requestAnimationFrame(attempt);
          return;
        }
      }
      handled = request.n;
      row.current?.scrollIntoView({ block: "nearest" });
    };
    // After the field has been laid out.
    frame = requestAnimationFrame(attempt);
    return () => cancelAnimationFrame(frame);
  }, [request, line.id]);

  const tools = result && (result.kind === "value" || result.kind === "set" || result.kind === "def");
  return (
    <div
      className="scratch__line"
      ref={row}
      onKeyDown={(e) => {
        // Esc on one of the line's buttons goes back to the formula.
        if (e.key === "Escape" && (e.target as HTMLElement).tagName === "BUTTON") field.current?.mf.focus();
      }}
    >
      <div className="scratch__row">
        <span className="scratch__mark" aria-hidden="true">
          ›
        </span>
        <div className="scratch__field" ref={host} />
        <output className={fresh ? "scratch__answer" : "scratch__answer scratch__answer--preview"} aria-label="Answer">
          {result?.kind === "value" && <span className="user-text">= {result.text}</span>}
          {result?.kind === "set" && <span className="scratch__note">set</span>}
          {result?.kind === "def" && <span className="scratch__note">defined</span>}
        </output>
      </div>
      {result?.kind === "error" && (
        <p className="scratch__error" role="status">
          <Message text={result.message} />
        </p>
      )}
      {result?.kind === "plot" && (
        <div className="scratch__plot">
          <ScratchGraph plot={result.plot} />
          {result.plot.graph && (
            <button type="button" className="scratch__button" onMouseDown={keepFocus} onClick={toPage}>
              Put this graph on the page
            </button>
          )}
        </div>
      )}
      {tools && (
        <div className="scratch__tools">
          {result.kind === "value" && (
            <button type="button" className="scratch__button" onMouseDown={keepFocus} onClick={copy} title={keyText("Copy the answer (⌥↵)")}>
              {copied ? "Copied" : "Copy"}
            </button>
          )}
          <button type="button" className="scratch__button" onMouseDown={keepFocus} onClick={toPage} title={keyText("Put this on the page (⌘↵)")}>
            Put on page
          </button>
        </div>
      )}
    </div>
  );
}

/** A problem, with names and units (marked `like this` or “like this”) left in their own case. */
function Message({ text }: { text: string }) {
  return text.split(/(`[^`]*`|“[^”]*”)/).map((part, i) =>
    part.startsWith("`") ? (
      <span key={i} className="user-text">
        {part.slice(1, -1)}
      </span>
    ) : part.startsWith("“") ? (
      <span key={i} className="user-text">
        {part}
      </span>
    ) : (
      part
    ),
  );
}
