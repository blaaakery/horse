// The pop-out for making a stall inside a stall (D-023). It's allowed; it's
// just not approved of. Esc or the button closes it (and only it, not the barn).
import { useEffect, useRef } from "react";
import { openLink } from "../app/openLink";
import type { Scolding } from "./scolding";
import "./ScoldDialog.css";

export const CRUELTY_URL = "https://en.wikipedia.org/wiki/Cruelty_to_animals";

export function ScoldDialog({ scolding, onClose }: { scolding: Scolding; onClose: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); // close this, not the whole barn
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return (
    <div className="scold__backdrop" onContextMenu={(e) => e.preventDefault()}>
      <div className="scold" role="alertdialog" aria-labelledby="scold-title" aria-describedby="scold-text">
        <h2 id="scold-title" className="scold__title">
          a stall in a stall? seriously?
        </h2>
        <p id="scold-text" className="scold__text">
          {scolding}
        </p>
        <a
          className="scold__link"
          href={CRUELTY_URL}
          onClick={(e) => {
            e.preventDefault(); // open it in the browser, not in the app window
            openLink(CRUELTY_URL).catch((err: unknown) => console.warn("Could not open the link", err));
          }}
        >
          required reading
        </a>
        <div className="scold__actions">
          <button ref={button} type="button" className="scold__button" onClick={onClose}>
            i’m sorry
          </button>
        </div>
      </div>
    </div>
  );
}
