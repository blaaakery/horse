// The box for typing a label, right where the label is. Plain text is typed in
// an ordinary input; `$` opens a real math field with the same autocomplete as
// the page (so `$vecF` gives F⃗), and Space, Esc or `$` closes it again.
import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { attachMathInput, type Way } from "../math/mathInput";
import { createMathField, focusMathField, type MathfieldElement } from "../math/mathlive";
import { mod } from "../platform";

interface Part {
  key: number;
  math: boolean;
  value: string;
}

let nextKey = 1;
const part = (math: boolean, value: string): Part => ({ key: nextKey++, math, value });

/** Label source -> text, math, text, … , text (always a text box at both ends). */
function toParts(label: string): Part[] {
  const pieces = label.split(/(?<!\\)\$/);
  if (pieces.length % 2 === 0) {
    const tail = pieces.pop() as string;
    pieces[pieces.length - 1] += `$${tail}`;
  }
  return pieces.map((p, i) => part(i % 2 === 1, i % 2 ? p : p.replace(/\\\$/g, "$")));
}

export function fromParts(parts: readonly { math: boolean; value: string }[]): string {
  return parts
    .map((p) => (p.math ? (p.value.trim() ? `$${p.value}$` : "") : p.value.replace(/\$/g, "\\$")))
    .join("")
    .trim();
}

type Focus = { key: number; at: "start" | "end" | number };

export function DiagramLabel(props: {
  label: string;
  /** The key that opened the box, typed at the end ("$" starts a formula). */
  seed?: string;
  style: CSSProperties;
  /** Every change, so nothing is lost if drawing ends while the box is open. */
  onDraft: (label: string) => void;
  /** ⌥ and an arrow key. */
  onAim: (arrow: string) => void;
  /** `next` is true when Tab asked to move on. */
  onDone: (label: string, next: boolean, how: "key" | "blur") => void;
}) {
  const [parts, setParts] = useState<Part[]>(() => {
    const start = toParts(props.label);
    const last = start[start.length - 1];
    if (props.seed === "$") start.push(part(true, ""), part(false, ""));
    else if (props.seed) last.value += props.seed;
    return start;
  });
  const [focus, setFocus] = useState<Focus>(() => ({
    key: parts[props.seed === "$" ? parts.length - 2 : parts.length - 1].key,
    at: "end",
  }));
  /** Keys typed while a new formula is still getting ready (a few frames). */
  const waiting = useRef<string[] | null>(props.seed === "$" ? [] : null);
  const latest = useRef(parts);
  const done = useRef(false);
  const box = useRef<HTMLDivElement>(null);

  const finish = useCallback(
    (next: boolean, how: "key" | "blur" = "key") => {
      if (done.current) return;
      done.current = true;
      props.onDone(fromParts(latest.current), next, how);
    },
    [props],
  );
  const update = (list: Part[]) => {
    latest.current = list;
    setParts(list);
    props.onDraft(fromParts(list));
  };
  const setValue = (key: number, value: string) => update(latest.current.map((p) => (p.key === key ? { ...p, value } : p)));

  /** Move from the part `key` into its neighbour. */
  const step = (key: number, way: Way) => {
    const list = latest.current;
    const i = list.findIndex((p) => p.key === key);
    const to = list[i + (way === "forward" ? 1 : -1)];
    if (to) setFocus({ key: to.key, at: way === "forward" ? "start" : "end" });
  };
  /** Take an emptied formula out and join the text on both sides. */
  const removeMath = (key: number) => {
    const list = latest.current;
    const i = list.findIndex((p) => p.key === key);
    const before = list[i - 1];
    const after = list[i + 1];
    const joined = { ...before, value: before.value + after.value };
    update([...list.slice(0, i - 1), joined, ...list.slice(i + 2)]);
    setFocus({ key: joined.key, at: before.value.length });
  };
  /** `$` in the text: start a formula at the caret. */
  const openMath = (key: number, from: number, to: number) => {
    const list = latest.current;
    const i = list.findIndex((p) => p.key === key);
    const left = { ...list[i], value: list[i].value.slice(0, from) };
    const math = part(true, "");
    waiting.current = [];
    const right = part(false, list[i].value.slice(to));
    update([...list.slice(0, i), left, math, right, ...list.slice(i + 1)]);
    setFocus({ key: math.key, at: "end" });
  };

  const textKey = (p: Part, e: KeyboardEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const from = input.selectionStart ?? 0;
    const to = input.selectionEnd ?? from;
    const stop = () => e.preventDefault();
    if (waiting.current && e.key.length === 1 && !e.metaKey && !e.ctrlKey) {
      stop();
      waiting.current.push(e.key);
    } else if (e.key === "$") {
      stop();
      openMath(p.key, from, to);
    } else if (e.key === "Enter" || e.key === "Escape") {
      stop();
      finish(false);
    } else if (e.key === "Tab") {
      stop();
      finish(!e.shiftKey);
    } else if ((e.key === "ArrowLeft" || e.key === "Backspace") && from === 0 && to === 0 && !mod(e)) {
      stop();
      step(p.key, "backward");
    } else if (e.key === "ArrowRight" && from === p.value.length && !mod(e)) {
      stop();
      step(p.key, "forward");
    }
  };

  return (
    <div
      ref={box}
      className="dgm-label-edit user-text"
      role="group"
      aria-label="Edit label"
      style={props.style}
      // Keys and clicks here are the label's, not the drawing's.
      onKeyDownCapture={(e) => {
        if (!e.altKey || mod(e) || !e.key.startsWith("Arrow")) return;
        e.preventDefault();
        e.stopPropagation();
        props.onAim(e.key);
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onBlur={(e) => {
        const to = e.relatedTarget;
        if (to instanceof Node && box.current?.contains(to)) return;
        // Moving between parts can blur for a moment; only leave if focus really left.
        setTimeout(() => {
          if (box.current && !box.current.contains(document.activeElement)) finish(false, "blur");
        });
      }}
    >
      {parts.map((p, i) =>
        p.math ? (
          <MathPart
            key={p.key}
            value={p.value}
            focus={focus.key === p.key ? focus : null}
            onChange={(v) => setValue(p.key, v)}
            onLeave={(way) => step(p.key, way)}
            onBackspace={(empty) => (empty ? removeMath(p.key) : step(p.key, "backward"))}
            onDone={finish}
            onFocus={(mf) => {
              const typed = waiting.current;
              waiting.current = null;
              typed?.forEach((k) => mf.executeCommand(["typedText", k]));
              setFocus((f) => (f.key === p.key ? f : { key: p.key, at: "end" }));
            }}
          />
        ) : (
          <TextPart
            key={p.key}
            value={p.value}
            alone={parts.length === 1}
            // Opened by `$`: this box holds the keys until the formula has them.
            holdKeys={props.seed === "$" && i === parts.length - 3}
            focus={focus.key === p.key ? focus : null}
            onChange={(v) => setValue(p.key, v)}
            onKeyDown={(e) => textKey(p, e)}
          />
        ),
      )}
    </div>
  );
}

function TextPart(props: {
  value: string;
  alone: boolean;
  holdKeys: boolean;
  focus: Focus | null;
  onChange: (value: string) => void;
  onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const { focus } = props;
  useLayoutEffect(() => {
    const input = ref.current;
    if (!input || !focus) return;
    input.focus();
    const at = focus.at === "start" ? 0 : focus.at === "end" ? input.value.length : focus.at;
    input.setSelectionRange(at, at);
  }, [focus]);
  const hold = useRef(props.holdKeys);
  useLayoutEffect(() => {
    if (hold.current) ref.current?.focus();
  }, []);
  const size = Math.max(props.value.length + 1, props.alone ? 8 : 1);
  return (
    <input
      ref={ref}
      className="dgm-label-edit__text"
      aria-label="Label"
      placeholder={props.alone ? "Label, $ for math" : ""}
      spellCheck={false}
      style={{ width: `${props.alone && !props.value ? 18 : size}ch` }}
      value={props.value}
      onChange={(e) => props.onChange(e.target.value)}
      onKeyDown={props.onKeyDown}
    />
  );
}

function MathPart(props: {
  value: string;
  focus: Focus | null;
  onChange: (latex: string) => void;
  onLeave: (way: Way) => void;
  onBackspace: (empty: boolean) => void;
  onDone: (next: boolean) => void;
  onFocus: (mf: MathfieldElement) => void;
}) {
  const holder = useRef<HTMLSpanElement>(null);
  const field = useRef<MathfieldElement | null>(null);
  const live = useRef(props);
  useLayoutEffect(() => {
    live.current = props;
  });

  useLayoutEffect(() => {
    const mf = createMathField(live.current.value);
    holder.current?.append(mf);
    field.current = mf;
    const input = attachMathInput(mf, {
      changed: () => live.current.onChange(mf.value),
      leave: (way) => live.current.onLeave(way),
      moveOut: (way) => live.current.onLeave(way),
      enter: () => live.current.onDone(false),
      toggleMode: () => live.current.onLeave("forward"),
      backspaceAtStart: () => live.current.onBackspace(mf.value.trim() === ""),
      spaceAtEnd: () => {
        live.current.onLeave("forward");
        return true;
      },
      key(e) {
        if (e.key !== "$" || e.metaKey || e.ctrlKey) return false;
        live.current.onLeave("forward");
        return true;
      },
    });
    // Added after horse's own handler, so Tab only gets here when no suggestion or slot used it.
    mf.addEventListener(
      "keydown",
      (e) => {
        if (e.key !== "Tab" || e.defaultPrevented) return;
        e.preventDefault();
        e.stopPropagation();
        live.current.onDone(!e.shiftKey);
      },
      { capture: true },
    );
    mf.addEventListener("focus", () => live.current.onFocus(mf));
    return () => {
      input.destroy();
      mf.remove();
    };
  }, []);

  const wanted = props.focus !== null;
  useLayoutEffect(() => {
    if (!wanted) return;
    let tries = 0;
    let frame = 0;
    const attempt = () => {
      const mf = field.current;
      if (!mf || mf.hasFocus()) return;
      focusMathField(mf, live.current.focus?.at === "start" ? "start" : "end");
      if (!mf.hasFocus() && ++tries < 30) frame = requestAnimationFrame(attempt);
    };
    attempt();
    return () => cancelAnimationFrame(frame);
  }, [wanted]);

  return <span ref={holder} className="dgm-label-edit__math" />;
}
