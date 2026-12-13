// The Start Center (design/mockups/Library.dc.html): where you pick a note.
// Left: Open File, the source you're looking at, and Create. Top: notebook,
// sort and search. Right: a grid of page-shaped cards, one per note.
import { convertLatexToMarkup } from "mathlive";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FileBackend } from "../io/files";
import { filterCards, loadCards, sortCards, type NoteCard, type SortOrder } from "../io/library";
import { validateNotebookName } from "../io/notebooks";
import { Icon, type IconName } from "./icons";
import "./StartCenter.css";

/** What the grid shows: the recent list, every notebook, or one notebook. */
const RECENT = "\u0000recent";
const ALL = "\u0000all";

interface Props {
  files: FileBackend;
  /** The recent-documents list, newest first. */
  recentPaths: string[];
  /** Open a note (a path, or null to show the Open dialog). Resolves false if cancelled. */
  onOpen: (path: string | null) => Promise<boolean>;
  /** Start a new blank note. Resolves false if cancelled. */
  onNew: () => Promise<boolean>;
  onClose: () => void;
}

/** A formula typeset the way the page shows it. */
function Formula({ latex }: { latex: string }) {
  // The markup comes from MathLive's own renderer, the same one the page uses for this LaTeX.
  const html = useMemo(() => convertLatexToMarkup(latex), [latex]);
  return <span className="card__formula" dangerouslySetInnerHTML={{ __html: html }} />;
}

function SideButton(props: { icon: IconName; label: string; active?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      className={props.active ? "start__side-btn start__side-btn--active" : "start__side-btn"}
      onClick={props.onClick}
    >
      <Icon name={props.icon} />
      {props.label}
    </button>
  );
}

export function StartCenter({ files, recentPaths, onOpen, onNew, onClose }: Props) {
  const [notebooks, setNotebooks] = useState<string[]>([]);
  const [source, setSource] = useState(RECENT);
  const [sort, setSort] = useState<SortOrder>("modified");
  const [query, setQuery] = useState("");
  // The notes last read, and which request they answer (so we know when they're stale).
  const [loaded, setLoaded] = useState<{ key: string; cards: NoteCard[]; failed: number } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [naming, setNaming] = useState<string | null>(null); // text in the "new notebook" box, or null when closed
  const [problem, setProblem] = useState<string | null>(null);

  const refreshNotebooks = () =>
    files
      .listNotebooks()
      .then(setNotebooks)
      .catch((err: unknown) => console.warn("Could not list notebooks", err));
  useEffect(() => void refreshNotebooks(), []); // eslint-disable-line react-hooks/exhaustive-deps

  // Read the notes for whatever the grid is showing.
  const recentKey = recentPaths.join("\n");
  const requestKey = `${source}\n${notebooks.join("\n")}\n${recentKey}`;
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let paths: string[];
      if (source === RECENT) paths = recentPaths;
      else if (source === ALL) paths = (await Promise.all(notebooks.map((n) => files.listNotes(n)))).flat();
      else paths = await files.listNotes(source);
      const result = await loadCards(files, paths);
      if (!cancelled) setLoaded({ key: requestKey, cards: result.cards, failed: result.failed.length });
    })().catch((err: unknown) => {
      console.warn("Could not read the notes", err);
      if (!cancelled) setLoaded({ key: requestKey, cards: [], failed: 0 });
    });
    return () => {
      cancelled = true;
    };
    // recentKey stands for recentPaths (a new array each render, same contents).
  }, [files, source, notebooks, recentKey, requestKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const loading = loaded?.key !== requestKey;
  const cards = loaded?.cards;
  const failed = loaded?.failed ?? 0;
  const shown = useMemo(() => sortCards(filterCards(cards ?? [], query), sort), [cards, query, sort]);

  const open = async (path: string | null) => {
    if (await onOpen(path)) onClose();
  };

  // Keys while the Start Center is up. Esc goes back to the note; Return opens
  // the selected card (clicking a button doesn't focus it on macOS, so we can't
  // rely on the card having the keyboard).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement;
      if (e.key === "Enter" && selected && !typing && !(e.target instanceof HTMLButtonElement)) {
        void open(selected);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }); // every render: it reads the latest `selected` and `open`

  // Take the keyboard when this opens, so keys can't go to the page underneath.
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => root.current?.focus(), []);

  const makeNotebook = async () => {
    const checked = validateNotebookName(naming ?? "");
    if (!checked.ok) return setProblem(checked.reason);
    try {
      await files.createNotebook(checked.name);
    } catch (err) {
      return setProblem(err instanceof Error ? err.message : String(err));
    }
    setNaming(null);
    setProblem(null);
    await refreshNotebooks();
    setSource(checked.name);
  };

  const empty =
    source === RECENT ? "No recent notes yet. Create one, or open a file." : "There are no notes here yet.";

  return (
    <div className="start" role="dialog" aria-label="Start Center" ref={root} tabIndex={-1}>
      <aside className="start__side">
        <div className="start__brand">noted</div>
        <SideButton icon="folder" label="Open File" onClick={() => void open(null)} />
        <SideButton icon="recent" label="Recent Documents" active={source === RECENT} onClick={() => setSource(RECENT)} />
        <div className="start__rule" />
        <div className="start__heading">Create:</div>
        <SideButton
          icon="document"
          label="Notes Document"
          onClick={() =>
            void onNew().then((ok) => {
              if (ok) onClose();
            })
          }
        />
        <SideButton icon="notebook" label="Notebook" onClick={() => setNaming(naming === null ? "" : null)} />
        {naming !== null && (
          <div className="start__naming">
            <input
              autoFocus
              aria-label="Notebook name"
              placeholder="Notebook name"
              value={naming}
              onChange={(e) => {
                setNaming(e.target.value);
                setProblem(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") void makeNotebook();
                if (e.key === "Escape") {
                  e.stopPropagation(); // close the box, not the whole Start Center
                  setNaming(null);
                  setProblem(null);
                }
              }}
            />
            {problem && <div className="start__problem">{problem}</div>}
          </div>
        )}
      </aside>

      <main className="start__main">
        <div className="start__bar">
          <label>
            Notebook:{" "}
            <select value={source} onChange={(e) => setSource(e.target.value)} aria-label="Notebook">
              <option value={RECENT}>Recent</option>
              <option value={ALL}>All notebooks</option>
              {notebooks.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label>
            Sort:{" "}
            <select value={sort} onChange={(e) => setSort(e.target.value as SortOrder)} aria-label="Sort">
              <option value="modified">Last Modified</option>
              <option value="name">Name</option>
            </select>
          </label>
          <label className="start__search">
            <Icon name="search" />
            <input
              aria-label="Search notes"
              placeholder="Search notes and formulas"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>

        <div className="start__grid">
          {shown.map((c) => (
            <button
              key={c.path}
              type="button"
              className={c.path === selected ? "card card--selected" : "card"}
              title={`${c.path}\nModified ${new Date(c.modified).toLocaleString()}`}
              onClick={(e) => {
                e.currentTarget.focus(); // macOS doesn't focus a button on click
                setSelected(c.path);
              }}
              onDoubleClick={() => void open(c.path)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void open(c.path);
              }}
            >
              <span className="card__page" aria-hidden="true">
                <span className="card__title">{c.name}</span>
                <span className="card__rule" />
                {c.lines.map((line, i) => (
                  <span key={i} className="card__line">
                    {line.map((piece, j) => (typeof piece === "string" ? piece : <Formula key={j} latex={piece.latex} />))}
                  </span>
                ))}
                {c.math && (
                  <span className="card__math">
                    <Formula latex={c.math} />
                  </span>
                )}
              </span>
              <span className="card__name">{c.name}</span>
            </button>
          ))}
          {!loading && shown.length === 0 && (
            <div className="start__empty">{query ? "No notes match your search." : empty}</div>
          )}
        </div>
        {failed > 0 && (
          <div className="start__footer">
            {failed === 1 ? "1 note couldn’t be read and isn’t shown." : `${failed} notes couldn’t be read and aren’t shown.`}
          </div>
        )}
      </main>
    </div>
  );
}
