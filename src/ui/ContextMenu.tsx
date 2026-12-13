// A right-click menu: a small floating list at the mouse. Used by the barn.
// It closes on a click anywhere else, on Esc, on scroll and when the window
// loses focus, like a native one.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import "./ContextMenu.css";

export interface MenuItem {
  label: string;
  onClick: () => void;
}

interface Props {
  /** Where the mouse was (window coordinates). */
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
}

export function ContextMenu({ x, y, items, onClose }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ x, y });

  // Keep the whole menu on screen: if it would run off the right or bottom edge, slide it back.
  useLayoutEffect(() => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    setAt({ x: Math.max(0, Math.min(x, window.innerWidth - r.width - 4)), y: Math.max(0, Math.min(y, window.innerHeight - r.height - 4)) });
  }, [x, y]);

  useEffect(() => {
    const away = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); // close the menu, not the whole barn
      onClose();
    };
    // Capture phase, so we hear the click before the thing under it acts on it.
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("blur", onClose);
    window.addEventListener("wheel", onClose, true);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("blur", onClose);
      window.removeEventListener("wheel", onClose, true);
    };
  }, [onClose]);

  return (
    <div
      ref={box}
      className="ctxmenu"
      role="menu"
      style={{ left: at.x, top: at.y }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          className="ctxmenu__item"
          onClick={() => {
            onClose();
            item.onClick();
          }}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
