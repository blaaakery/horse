// A dialog box in the app window (Settings, Word Count, Hyperlink…): a title,
// a body and a row of buttons. Esc or Cancel closes it; Esc never also closes
// what's under it. The first field (or the default button) gets the keyboard.
import { useEffect, useLayoutEffect, useRef, type FormEvent, type ReactNode } from "react";
import "./Modal.css";

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** The main button ("OK", "Insert"…). Submitting the form (Return) runs it too. Omit for an info box. */
  confirm?: { label: string; onConfirm: () => void; disabled?: boolean };
  /** Text of the closing button: "Cancel" with a confirm button, "Close" without. */
  closeLabel?: string;
  wide?: boolean;
}

export function Modal({ title, onClose, children, confirm, closeLabel, wide }: Props) {
  const box = useRef<HTMLFormElement>(null);

  // A layout effect, so Esc works from the very first frame the dialog is visible.
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); // close this, not the barn or a formula underneath
      e.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  // Focus the first field, or else the main button.
  useEffect(() => {
    const first = box.current?.querySelector<HTMLElement>("input, select, textarea, [data-autofocus]");
    (first ?? box.current?.querySelector<HTMLElement>("button[type=submit], button"))?.focus();
  }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (confirm && !confirm.disabled) confirm.onConfirm();
    else if (!confirm) onClose();
  };

  return (
    <div className="modal__backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        ref={box}
        className={wide ? "modal modal--wide" : "modal"}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onSubmit={submit}
        onContextMenu={(e) => e.preventDefault()}
      >
        <h2 className="modal__title">{title}</h2>
        <div className="modal__body">{children}</div>
        <div className="modal__actions">
          <button type="button" className="modal__button" onClick={onClose}>
            {closeLabel ?? (confirm ? "Cancel" : "Close")}
          </button>
          {confirm && (
            <button type="submit" className="modal__button modal__button--main" disabled={confirm.disabled}>
              {confirm.label}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

/** A labelled row inside a dialog: label on the left, control on the right. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="modal__field">
      <span className="modal__label">{label}</span>
      <span className="modal__control">{children}</span>
    </label>
  );
}
