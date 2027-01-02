// File ▸ New from Template…: small pictures of each template, horse's own
// first, then yours. Type to filter, arrows to move, Return to pick. Yours can
// be renamed (F2) and deleted (⌘⌫), and a delete can be undone.
//
// The keyboard stays in the filter box the whole time.
import type { JSONContent } from "@tiptap/core";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import type { NoteSymbol } from "../../math/symbols";
import { templateStore } from "../../templates/files";
import { BUILT_IN } from "../../templates";
import { filterTemplates, nextRow } from "../../templates/search";
import type { Template } from "../../templates/types";
import { Modal } from "../Modal";
import { TemplatePreview } from "../TemplatePreview";
import "./TemplatesDialog.css";
import { isDeleteKey, keyText } from "../../platform";

/** What a template puts in a new note. */
export interface TemplateContent {
  title: string;
  content: JSONContent;
  symbols: readonly NoteSymbol[];
}

// Clicking a card or button mustn't take the keyboard from the filter box.
const keepFocus = (e: MouseEvent) => e.preventDefault();

export function TemplatesDialog(props: { onPick: (t: TemplateContent) => void; onClose: () => void }) {
  const [yours, setYours] = useState<Template[]>([]);
  const [query, setQuery] = useState("");
  // Which card is selected. Null: the best match for what's typed.
  const [index, setIndex] = useState<number | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [deleted, setDeleted] = useState<{ template: Template; at: number } | null>(null);
  const [problem, setProblem] = useState("");
  const grid = useRef<HTMLDivElement>(null);
  const filter = useRef<HTMLInputElement>(null);

  useEffect(() => {
    templateStore
      .list()
      .then(setYours)
      .catch((err: unknown) => {
        console.warn("Could not read your templates", err);
        setProblem("Couldn’t read your own templates. Close this and try again; nothing has been changed.");
      });
  }, []);

  const builtIn = useMemo(() => filterTemplates(BUILT_IN, query), [query]);
  const own = useMemo(() => filterTemplates(yours, query), [yours, query]);
  const shown = [...builtIn, ...own];
  // With words typed, a name match wins, even one of yours listed below the built-in ones.
  const words = query.trim().toLowerCase();
  const best = words ? shown.findIndex((t) => t.name.toLowerCase().includes(words)) : 0;
  const at = Math.min(index ?? Math.max(0, best), Math.max(0, shown.length - 1));
  const current = shown[at];
  const currentIsYours = current !== undefined && own.includes(current);

  useEffect(() => {
    grid.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [at, query]);

  const pick = (t: Template) => props.onPick({ title: t.name, content: t.content, symbols: t.symbols });

  /** Run a change to your list, and say plainly if it didn't save. */
  const change = (job: Promise<Template[]>) => {
    setProblem("");
    job.then(setYours).catch((err: unknown) => {
      console.warn("Could not save your templates", err);
      setProblem("That didn’t save. Check there’s free disk space, then try again.");
    });
  };
  const startRename = () => {
    if (current && currentIsYours) setRenaming({ id: current.id, name: current.name });
  };
  const stopRename = () => {
    setRenaming(null);
    filter.current?.focus();
  };
  const finishRename = () => {
    if (renaming) change(templateStore.rename(renaming.id, renaming.name));
    stopRename();
  };
  const remove = () => {
    if (!current || !currentIsYours) return;
    setDeleted({ template: current, at: yours.findIndex((t) => t.id === current.id) });
    change(templateStore.remove(current.id));
    filter.current?.focus();
  };
  const undo = () => {
    if (deleted) change(templateStore.insertAt(deleted.at, deleted.template));
    setDeleted(null);
  };

  const move = (to: number) => setIndex(Math.max(0, Math.min(shown.length - 1, to)));
  const vertical = (dir: 1 | -1) => {
    const cards = [...(grid.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
    move(nextRow(cards.map((c) => ({ left: c.offsetLeft, top: c.offsetTop })), at, dir));
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    const used = () => e.preventDefault();
    if (e.key === "Enter") {
      used();
      if (current) pick(current);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      used();
      vertical(e.key === "ArrowDown" ? 1 : -1);
    } else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && query === "") {
      used(); // with words in the box, ← and → move through them as usual
      move(at + (e.key === "ArrowRight" ? 1 : -1));
    } else if (e.key === "F2") {
      used();
      startRename();
    } else if (isDeleteKey(e) && query === "") {
      used();
      remove();
    }
  };

  const card = (t: Template, i: number) => (
    <div
      key={t.id}
      id={`tpl-${t.id}`}
      role="option"
      aria-selected={i === at}
      aria-label={`${t.name}. ${t.description}`}
      className="tpl__card"
      onMouseDown={keepFocus}
      onMouseMove={() => i !== at && !renaming && setIndex(i)}
      onClick={() => pick(t)}
    >
      <TemplatePreview content={t.content} />
      {renaming?.id === t.id ? (
        <input
          autoFocus
          className="tpl__rename user-text"
          aria-label="New name"
          value={renaming.name}
          onFocus={(e) => e.currentTarget.select()}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => setRenaming({ id: t.id, name: e.target.value })}
          onBlur={() => setRenaming(null)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            finishRename();
          }}
        />
      ) : (
        <span className={own.includes(t) ? "tpl__name user-text" : "tpl__name"}>{t.name}</span>
      )}
      <span className={own.includes(t) ? "tpl__about user-text" : "tpl__about"}>{t.description}</span>
    </div>
  );

  return (
    // Esc (or Cancel) while renaming stops the renaming, not the dialog.
    <Modal title="New from Template" closeLabel="Cancel" onClose={renaming ? stopRename : props.onClose}>
      <input
        ref={filter}
        // Focused as it appears, so letters typed right after ⌥⌘N don't land in the note.
        autoFocus
        className="tpl__filter"
        role="combobox"
        aria-label="Find a template"
        aria-expanded="true"
        aria-controls="tpl-list"
        aria-activedescendant={current ? `tpl-${current.id}` : undefined}
        placeholder="Type to filter"
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setIndex(null);
        }}
        onKeyDown={onKey}
      />
      <div ref={grid} id="tpl-list" role="listbox" aria-label="Templates" className="tpl__scroll">
        {builtIn.length > 0 && <div className="tpl__grid">{builtIn.map(card)}</div>}
        {own.length > 0 && (
          <>
            <h3 className="tpl__heading">Yours</h3>
            <div className="tpl__grid">{own.map((t, i) => card(t, builtIn.length + i))}</div>
          </>
        )}
        {shown.length === 0 && <p className="modal__note">No template matches. Try fewer words.</p>}
        {!query && yours.length === 0 && (
          <p className="modal__note">To make your own, open a note and use File ▸ Save as Template.</p>
        )}
      </div>
      <div className="tpl__bar">
        <span className="tpl__status" role="status">
          {problem || (deleted && <>Deleted “<span className="user-text">{deleted.template.name}</span>”.</>)}
        </span>
        {deleted && (
          <button type="button" className="modal__button" onMouseDown={keepFocus} onClick={undo}>
            Undo
          </button>
        )}
        {currentIsYours && (
          <>
            <button type="button" className="modal__button" title="F2" onMouseDown={keepFocus} onClick={startRename}>
              Rename
            </button>
            <button type="button" className="modal__button" title={keyText("⌘⌫")} onMouseDown={keepFocus} onClick={remove}>
              Delete
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}
