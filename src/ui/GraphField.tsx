// A small math field for one graph expression (the Graph panel, and the empty
// graph on the page).
import { useEffect, useRef } from "react";
import { MathfieldElement } from "mathlive";

export function ExpressionField(props: {
  latex: string;
  label: string;
  onChange: (latex: string) => void;
  /** Take the keyboard as soon as it appears. */
  focus?: boolean;
  /** Enter or Escape was pressed, or the field lost the keyboard. */
  onDone?: (byKey: boolean) => void;
}) {
  const box = useRef<HTMLSpanElement>(null);
  const field = useRef<MathfieldElement | null>(null);
  // The latest callbacks, for the field's listeners (set after each render, not during it).
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });
  useEffect(() => {
    const mf = new MathfieldElement();
    mf.smartMode = false;
    mf.mathVirtualKeyboardPolicy = "manual";
    mf.popoverPolicy = "off";
    mf.value = latest.current.latex;
    mf.setAttribute("aria-label", latest.current.label);
    mf.addEventListener("input", () => latest.current.onChange(mf.value));
    mf.addEventListener("blur", () => latest.current.onDone?.(false));
    mf.addEventListener(
      "keydown",
      (e) => {
        if (latest.current.onDone && (e.key === "Enter" || e.key === "Escape")) {
          e.preventDefault();
          latest.current.onDone(true);
        }
      },
      { capture: true },
    );
    box.current?.append(mf);
    field.current = mf;
    // After the editor has finished putting the caret back in the page.
    const timer = latest.current.focus ? window.setTimeout(() => mf.focus(), 80) : undefined;
    return () => {
      window.clearTimeout(timer);
      mf.remove();
    };
  }, []);
  // Follow edits made elsewhere (in the note), but never while you're typing here.
  useEffect(() => {
    const mf = field.current;
    if (mf && !mf.hasFocus() && mf.value !== props.latex) mf.setValue(props.latex, { silenceNotifications: true });
  }, [props.latex]);
  return <span ref={box} className="gp-expr__field" />;
}
