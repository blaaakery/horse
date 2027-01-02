// Help ▸ horse Help: how to do each thing, one short topic at a time.
// Topics on the left (↑ and ↓ move between them), a few lines on the right.
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Modal } from "../Modal";
import "./HelpDialog.css";
import { keyText } from "../../platform";

/** Something you type or press, shown exactly as it is (capitals kept). */
const K = ({ children }: { children: string }) => <kbd className="help__key user-text">{keyText(children)}</kbd>;

interface Topic {
  name: string;
  lines: ReactNode[];
}

const TOPICS: Topic[] = [
  {
    name: "Math",
    lines: [
      <>
        <K>$</K> or <K>⌘M</K> starts a formula. <K>$$</K> on an empty line gives it the whole line.
      </>,
      <>
        Type words: <K>int</K>, <K>sqrt</K> and <K>theta</K> turn into ∫, √ and θ. <K>/</K> makes a fraction.
      </>,
      <>
        <K>Space</K> goes to the next box, then out of the formula. <K>Esc</K> leaves at once.
      </>,
      <>
        A digit after a letter is its power: <K>x2</K> is x².
      </>,
      <>
        <K>⌘↵</K> copies the formula to a new line below, for working step by step.
      </>,
      <>
        <K>⌘⇧N</K> numbers an equation. <K>@</K> in your text points at one, and its number stays right.
      </>,
      <>Pasting $x^2$ gives a real formula.</>,
    ],
  },
  {
    name: "Structure and symbols",
    lines: [
      <>The structure pane (the tree button on the right) draws the formula you&apos;re in as a tree and marks where you are.</>,
      <>
        Click a row to select that part, or press <K>⌘↑</K> to select outward.
      </>,
      <>&quot;Undefined so far&quot; lists letters your note hasn&apos;t explained yet.</>,
      <>In the Symbols deck, give a letter a meaning, a value and a unit, or add a constant like G with one click.</>,
    ],
  },
  {
    name: "Scratch",
    lines: [
      <>
        A calculator that types like the page. <K>↵</K> works a line out. It&apos;s never saved with your note.
      </>,
      <>
        <K>r = 6.4e6</K> keeps a value, <K>f(x) = x2</K> a function, and <K>ans</K> is the last answer.
      </>,
      <>
        Add units with <K>unit</K>, as in 9.8 <K>unit m/s2</K>. End with <K>in unit km/s</K> to convert.
      </>,
      <>
        <K>plot</K> draws the rest of the line. <K>⌘↵</K> puts a line on the page, <K>⌥↵</K> copies the answer.
      </>,
    ],
  },
  {
    name: "Graphs",
    lines: [
      <>{keyText("Click a graph, then drag to move around. Pinch or ⌘-scroll to zoom.")}</>,
      <>
        <K>0</K> fits everything back in view.
      </>,
      <>Point at a curve to read it. It snaps to zeros, peaks and crossings.</>,
      <>You can type y = x², x = 3, (2, 3), (cos t, sin t), y &gt; x, or y = x², 0 &lt; x &lt; 5.</>,
      <>Other letters become sliders under the graph. ▶ sweeps one.</>,
    ],
  },
  {
    name: "Diagrams",
    lines: [
      <>
        Insert ▸ Diagram, then drag: <K>R</K> box, <K>O</K> ellipse, <K>A</K> arrow, <K>L</K> line, <K>C</K> curve,{" "}
        <K>T</K> text, <K>D</K> dot.
      </>,
      <>
        <K>P</K> draws a polygon: click each corner, then the first one again (or <K>↵</K>) to close it.
      </>,
      <>
        Put a box near a slanted line and press Snap (or <K>/</K>) to lay it on the line. Arrows from a tilted box snap square to its sides.
      </>,
      <>
        Select a shape and press <K>F</K> for a force. Type its name, then <K>Tab</K> for the next one.
      </>,
      <>
        <K>↵</K> labels the selected shape. <K>$</K> in a label starts math, and <K>F_g</K> works without it.
      </>,
      <>
        <K>⇧</K> keeps circles round and lines straight, <K>⌥</K> turns snapping off, and <K>Esc</K> goes back a step.
      </>,
    ],
  },
  {
    name: "The barn",
    lines: [
      <>
        <K>⇧⌘O</K> opens the barn, where your horses (notes) live. Stalls are folders, and stalls can go inside stalls,
        if you can live with yourself.
      </>,
      <>{keyText("Just type to search every stall. Arrows move, Return opens, right-click has the rest.")}</>,
      <>&quot;Pick up where you left off&quot; takes you back to your last note, caret and all.</>,
      <>{keyText("Saving is automatic. ⌘S lets you name a horse and choose its stall.")}</>,
      <>If a note was changed somewhere else too, yours is kept beside it as &quot;(kept copy)&quot;.</>,
    ],
  },
  {
    name: "Templates and commands",
    lines: [
      <>
        <K>⌥⌘N</K> starts a note from a template. File ▸ Save as Template keeps one of yours.
      </>,
      <>
        Make your own math word in the Math deck, under Your commands. Start from the formula you&apos;re in, and type{" "}
        <K>?</K> over a letter to make it a box.
      </>,
    ],
  },
  {
    name: "Window and focus",
    lines: [
      <>The tabs at the right edge pick what the column shows. Click the open one to hide it.</>,
      <>Drag the line beside the page to change the width. Double-click it to reset.</>,
      <>The status bar has a timer that shows the time left, if you want one.</>,
    ],
  },
  {
    name: "Sharing",
    lines: [
      <>File ▸ Export makes a PDF, Word, LaTeX or Markdown copy. Your note doesn&apos;t change.</>,
      <>Word keeps formulas as equations you can edit, and graphs and diagrams as pictures.</>,
      <>Math ▸ Copy as Image puts a formula on the clipboard as a sharp picture.</>,
    ],
  },
];

export function HelpDialog({ onClose, onMathGuide }: { onClose: () => void; onMathGuide: () => void }) {
  const [open, setOpen] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const topic = TOPICS[open]!;

  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (open + step + TOPICS.length) % TOPICS.length;
    setOpen(next);
    tabs.current[next]?.focus();
  };

  return (
    <Modal title="horse Help" onClose={onClose} wide>
      <div className="help">
        <div className="help__topics" role="tablist" aria-orientation="vertical" aria-label="Topics" onKeyDown={onKeyDown}>
          {TOPICS.map((t, i) => (
            <button
              key={t.name}
              ref={(el) => void (tabs.current[i] = el)}
              type="button"
              role="tab"
              id={`help-tab-${i}`}
              aria-selected={i === open}
              aria-controls="help-lines"
              tabIndex={i === open ? 0 : -1}
              className="help__topic"
              onClick={() => setOpen(i)}
            >
              {t.name}
            </button>
          ))}
        </div>
        <div className="help__lines" role="tabpanel" id="help-lines" aria-labelledby={`help-tab-${open}`}>
          {topic.lines.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
          {open === 0 && (
            <button type="button" className="modal__button help__more" onClick={onMathGuide}>
              Every word you can type
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
