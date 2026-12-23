// Small Writer-style controls used by the toolbars.
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import type { NamedColor } from "../editor/palette";
import "./controls.css";

// Clicking a toolbar button must not move focus out of the document, or the
// caret and selection would disappear. preventDefault on mousedown keeps it.
const keepEditorFocus = (e: MouseEvent) => e.preventDefault();

export function ToolButton(props: {
  label: string;
  /** Tooltip; defaults to the label. */
  title?: string;
  pressed?: boolean;
  /** Fits a word next to the icon, like "Σ Math Lock". */
  wide?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  const { label, title, pressed, wide, disabled, onClick, children } = props;
  return (
    <button
      type="button"
      className={wide ? "tb tb--wide" : "tb"}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      title={title ?? label}
      onMouseDown={keepEditorFocus}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** "Σ math lock", on the main toolbar and the Full Screen bar (D-030). */
export function MathLockLabel() {
  return (
    <span className="mathlock">
      <span className="mathlock__sigma user-text" aria-hidden="true">
        Σ
      </span>
      <span>Math Lock</span>
    </span>
  );
}

export function Separator() {
  return <span className="tb-sep" aria-hidden="true" />;
}

/**
 * A Writer combo box: a field showing the value plus a separate ▼ section.
 * A transparent native <select> sits on top, so clicking opens the standard
 * macOS menu and keyboard/VoiceOver support comes for free.
 */
export function ComboBox<T extends string | number>(props: {
  label: string;
  width: number;
  value: T;
  display?: (value: T) => string;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const { label, width, value, display, options, onChange } = props;
  const shown = display ? display(value) : String(value);
  // The current value may not be in the list (e.g. a pasted 13.5 pt); show it anyway.
  const list = options.some((o) => o.value === value) ? options : [{ value, label: shown }, ...options];

  return (
    <span className="combo" style={{ width }} title={label}>
      <span className="combo__value">{shown}</span>
      <span className="combo__arrow" aria-hidden="true">
        ▼
      </span>
      <select
        className="combo__select"
        aria-label={label}
        value={String(value)}
        onChange={(e) => {
          const picked = list.find((o) => String(o.value) === e.target.value);
          if (picked) onChange(picked.value);
        }}
      >
        {list.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    </span>
  );
}

/**
 * Writer's split color button: the left part applies the last-used color,
 * the ▼ opens a palette. `null` means "Automatic" / "No Fill".
 */
export function ColorButton(props: {
  label: string;
  noneLabel: string;
  colors: readonly NamedColor[];
  initial: NamedColor;
  onApply: (color: string | null) => void;
  renderIcon: (color: string) => ReactNode;
}) {
  const { label, noneLabel, colors, initial, onApply, renderIcon } = props;
  const [last, setLast] = useState<NamedColor>(initial);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);

  // Close the palette on a click elsewhere or on Esc.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: globalThis.MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = (color: NamedColor | null) => {
    if (color) setLast(color);
    onApply(color ? color.value : null);
    setOpen(false);
  };

  return (
    <span className="split" ref={root}>
      <button
        type="button"
        className="tb split__main"
        aria-label={`${label}: ${last.name}`}
        title={`${label} (${last.name})`}
        onMouseDown={keepEditorFocus}
        onClick={() => onApply(last.value)}
      >
        {renderIcon(last.value)}
      </button>
      <button
        type="button"
        className="tb split__arrow"
        aria-label={`${label} palette`}
        aria-expanded={open}
        aria-haspopup="true"
        onMouseDown={keepEditorFocus}
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden="true">▼</span>
      </button>
      {open && (
        <div className="palette" role="menu" aria-label={label}>
          <button
            type="button"
            role="menuitem"
            className="palette__none"
            onMouseDown={keepEditorFocus}
            onClick={() => pick(null)}
          >
            {noneLabel}
          </button>
          <div className="palette__grid">
            {colors.map((c) => (
              <button
                key={c.value}
                type="button"
                role="menuitem"
                className="palette__swatch"
                aria-label={c.name}
                title={c.name}
                style={{ background: c.value }}
                onMouseDown={keepEditorFocus}
                onClick={() => pick(c)}
              />
            ))}
          </div>
        </div>
      )}
    </span>
  );
}
