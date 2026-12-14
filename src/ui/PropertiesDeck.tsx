// The sidebar's Properties deck (design/mockups/Main.dc.html): Character,
// Paragraph, Math and Page panels that follow the caret, like Writer's.
// Each panel folds with its ▼/▶ header.
import { useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { ACTIONS } from "../editor/actions";
import { FONTS, FONT_SIZES, applyFont, applyFontSize, formatSize, readToolbarState, sameToolbarState } from "../editor/format";
import { insertMath } from "../editor/insertMath";
import { LINE_SPACINGS } from "../editor/lineSpacing";
import type { Mode } from "../editor/mathMode";
import { TRIGGERS } from "../math/commands";
import { onRecentMath, recentMath } from "../math/recentMath";
import { MARGIN_CHOICES, PAPER, type PaperSize, type Prefs } from "../app/prefs";
import { ComboBox, ToolButton } from "./controls";
import { Formula } from "./Formula";
import { GraphPanels } from "./GraphPanels";
import { readGraph } from "../graph/graphModel";
import { NodeSelection } from "@tiptap/pm/state";
import "./PropertiesDeck.css";

const FONT_OPTIONS = FONTS.map((f) => ({ value: f, label: f }));
const SIZE_OPTIONS = FONT_SIZES.map((s) => ({ value: s, label: formatSize(s) }));
const MARGIN_NAMES: Record<number, string> = { 0.5: "Narrow", 0.75: "Moderate", 1: "Normal", 1.25: "Wide", 1.5: "Wider" };
/** Space above/below goes up and down in steps of this many inches, like Writer's spin boxes. */
const SPACE_STEP = 0.02;

// Clicking in the deck mustn't take the caret out of the page.
const keepEditorFocus = (e: MouseEvent) => e.preventDefault();

function Panel({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="panel" aria-label={title}>
      <button type="button" className="panel__head" aria-expanded={open} onMouseDown={keepEditorFocus} onClick={() => setOpen(!open)}>
        <span className="panel__twisty" aria-hidden="true">
          {open ? "▼" : "▶"}
        </span>
        {title}
      </button>
      {open && <div className="panel__body">{children}</div>}
    </section>
  );
}

/** What the Paragraph panel shows for the paragraph the caret is in. */
interface ParagraphState {
  above: number;
  below: number;
  line: number | null;
}

function readParagraph(editor: Editor): ParagraphState {
  const block = editor.state.selection.$from.parent;
  const heading = block.type.name === "heading";
  // The style's own spacing (Note.css) when the paragraph has none of its own.
  const num = (v: unknown, d: number) => (typeof v === "number" ? v : d);
  return {
    above: num(block.attrs.spaceAbove, heading ? 0.17 : 0),
    below: num(block.attrs.spaceBelow, heading ? 0.08 : 0),
    line: typeof block.attrs.lineSpacing === "number" ? block.attrs.lineSpacing : null,
  };
}
const sameParagraph = (a: ParagraphState | null, b: ParagraphState | null) =>
  !!a && !!b && a.above === b.above && a.below === b.below && a.line === b.line;

/** An inches spin box: type a number, or use ▲▼. */
function Inches(props: { label: string; value: number; onChange: (inches: number) => void }) {
  const set = (v: number) => props.onChange(Math.max(0, Math.round(v * 100) / 100));
  return (
    <label className="panel__row">
      <span className="panel__label">{props.label}</span>
      <span className="spin">
        <input
          type="number"
          aria-label={`Space ${props.label.toLowerCase()} (inches)`}
          min={0}
          max={2}
          step={SPACE_STEP}
          value={props.value.toFixed(2)}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (Number.isFinite(v)) set(v);
          }}
        />
        <span className="spin__unit">″</span>
        <span className="spin__arrows">
          <button type="button" aria-label={`More space ${props.label.toLowerCase()}`} onMouseDown={keepEditorFocus} onClick={() => set(props.value + SPACE_STEP)}>
            ▲
          </button>
          <button type="button" aria-label={`Less space ${props.label.toLowerCase()}`} onMouseDown={keepEditorFocus} onClick={() => set(props.value - SPACE_STEP)}>
            ▼
          </button>
        </span>
      </span>
    </label>
  );
}

function Check(props: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    // Ticking a box keeps the caret in the page, like every other control in the deck.
    <label className="panel__check" onMouseDown={keepEditorFocus}>
      <input type="checkbox" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
      {props.label}
    </label>
  );
}

export function PropertiesDeck({ editor, mode, prefs, onPrefs }: { editor: Editor; mode: Mode; prefs: Prefs; onPrefs: (p: Prefs) => void }) {
  const ch = useEditorState({ editor, selector: ({ editor: e }) => readToolbarState(e), equalityFn: sameToolbarState });
  const para = useEditorState({ editor, selector: ({ editor: e }) => readParagraph(e), equalityFn: sameParagraph });
  const recent = useSyncExternalStore(onRecentMath, recentMath);
  // A selected graph turns this deck into the Graph panels, like Writer's contextual sidebar.
  const graphSel = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const s = e.state.selection;
      return s instanceof NodeSelection && s.node.type.name === "graphBlock" ? { pos: s.from, attrs: s.node.attrs } : null;
    },
    equalityFn: (a, b) => a === b || (!!a && !!b && a.pos === b.pos && a.attrs === b.attrs),
  });
  const set = <K extends keyof Prefs>(key: K, value: Prefs[K]) => onPrefs({ ...prefs, [key]: value });

  const toMath = () => {
    if (mode !== "math") editor.commands.toggleMathMode();
  };
  const toText = () => editor.storage.inlineMath.modes.active?.leave("forward");

  if (graphSel) return <GraphPanels editor={editor} pos={graphSel.pos} graph={readGraph(graphSel.attrs)} />;

  return (
    <div className="props">
      <Panel title="Character">
        <div className="panel__row">
          <ComboBox label="Font Name" width={150} value={ch.font} options={FONT_OPTIONS} onChange={(f) => applyFont(editor, f)} />
          <ComboBox label="Font Size" width={62} value={ch.sizePt} options={SIZE_OPTIONS} display={formatSize} onChange={(pt) => applyFontSize(editor, pt)} />
        </div>
        <div className="panel__row">
          <ToolButton label={ACTIONS.bold.label} pressed={ch.bold} onClick={() => ACTIONS.bold.run(editor)}>
            <b className="fmtbar__glyph">B</b>
          </ToolButton>
          <ToolButton label={ACTIONS.italic.label} pressed={ch.italic} onClick={() => ACTIONS.italic.run(editor)}>
            <i className="fmtbar__glyph fmtbar__glyph--serif">I</i>
          </ToolButton>
          <ToolButton label={ACTIONS.underline.label} pressed={ch.underline} onClick={() => ACTIONS.underline.run(editor)}>
            <u className="fmtbar__glyph">U</u>
          </ToolButton>
        </div>
      </Panel>

      <Panel title="Paragraph">
        <Inches label="Above" value={para.above} onChange={(v) => editor.chain().setParagraphSpace("above", v).run()} />
        <Inches label="Below" value={para.below} onChange={(v) => editor.chain().setParagraphSpace("below", v).run()} />
        <label className="panel__row">
          <span className="panel__label">Line</span>
          <select
            aria-label="Line spacing"
            value={para.line ?? ""}
            onChange={(e) => editor.chain().focus().setLineSpacing(e.target.value === "" ? null : Number(e.target.value)).run()}
          >
            <option value="">Single</option>
            {LINE_SPACINGS.filter((s) => s !== 1).map((s) => (
              <option key={s} value={s}>
                {s === 2 ? "Double" : `${s} lines`}
              </option>
            ))}
          </select>
        </label>
      </Panel>

      <Panel title="Math">
        <div className="seg" role="group" aria-label="Mode">
          <button type="button" aria-pressed={mode === "text"} onMouseDown={keepEditorFocus} onClick={toText}>
            Text
          </button>
          <button type="button" aria-pressed={mode === "math"} onMouseDown={keepEditorFocus} onClick={toMath}>
            Math
          </button>
        </div>
        <Check label="Autocomplete commands" checked={prefs.mathAutocomplete} onChange={(v) => set("mathAutocomplete", v)} />
        <Check label="Italic variables" checked={prefs.mathItalicVariables} onChange={(v) => set("mathItalicVariables", v)} />
        <Check label="Auto-upright function names (sin, log)" checked={prefs.mathUprightFunctions} onChange={(v) => set("mathUprightFunctions", v)} />
        <div className="panel__label panel__label--block">Recently used</div>
        {recent.length === 0 ? (
          <p className="panel__note">Commands you use show up here.</p>
        ) : (
          <div className="recent-math">
            {recent.map((code) => {
              const t = TRIGGERS.find((x) => x.trigger === code);
              if (!t) return null;
              return (
                <button
                  key={code}
                  type="button"
                  className="recent-math__item"
                  title={`${t.name} (type ${code})`}
                  aria-label={`${t.name} (${code})`}
                  onMouseDown={keepEditorFocus}
                  onClick={() => insertMath(editor, t)}
                >
                  <Formula latex={t.latex.replace(/\\placeholder\{\}/g, "\\square")} />
                </button>
              );
            })}
          </div>
        )}
      </Panel>

      <Panel title="Page">
        <label className="panel__row">
          <span className="panel__label">Format</span>
          <select aria-label="Paper format" value={prefs.paper} onChange={(e) => set("paper", e.target.value as PaperSize)}>
            {(Object.keys(PAPER) as PaperSize[]).map((p) => (
              <option key={p} value={p}>
                {p === "letter" ? "Letter" : "A4"}
              </option>
            ))}
          </select>
        </label>
        <label className="panel__row">
          <span className="panel__label">Margins</span>
          <select aria-label="Margins" value={prefs.marginInches} onChange={(e) => set("marginInches", Number(e.target.value))}>
            {MARGIN_CHOICES.map((m) => (
              <option key={m} value={m}>
                {MARGIN_NAMES[m]} ({m}″)
              </option>
            ))}
          </select>
        </label>
      </Panel>
    </div>
  );
}
