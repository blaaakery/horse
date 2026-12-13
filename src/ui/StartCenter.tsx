// The barn (design/mockups/Library.dc.html, "Start Center"): where you pick a horse.
// It's all visual, with no menus. The main area is two levels deep:
//   1. Stalls: a grid of stall tiles (folders). Click one to go in.
//   2. A stall: a grid of page-shaped cards, one per horse (note).
// Back and Forward walk through where you've been. The left side has the
// buttons (Open File, New horse, New stall) and your recent horses.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { FileBackend } from "../io/files";
import { filterCards, loadCards, sortCards, type NoteCard } from "../io/library";
import { validateStallName } from "../io/stalls";
import wordmark from "../assets/horse-wordmark.svg?raw";
import { ContextMenu, type MenuItem } from "./ContextMenu";
import { ScoldDialog } from "./ScoldDialog";
import { scold, type Scolding } from "./scolding";
import { Formula } from "./Formula";
import { Icon, type IconName } from "./icons";
import "./StartCenter.css";

/**
 * Where you are: null is the top level; a string is the stall you're inside,
 * as a path under ~/Documents/horse ("Astronomy", or "Astronomy/Moons" for a
 * stall in a stall).
 */
type Place = string | null;

/** How many recent horses the left side lists. */
const RECENT_SHOWN = 8;

/** Stands for the top level in the "which list is loaded" key. */
const ROOT = "\u0000root";

interface Props {
  files: FileBackend;
  /** The recent-documents list, newest first. */
  recentPaths: string[];
  /** Open a note (a path, or null to show the Open dialog). Resolves false if cancelled. */
  onOpen: (path: string | null) => Promise<boolean>;
  /** Start a new blank note, in `stall` if given (else loose). Resolves false if cancelled. */
  onNew: (stall?: string) => Promise<boolean>;
  onClose: () => void;
  /** The horse open in the editor behind the barn (it can't be renamed or deleted from here). */
  currentPath: string | null;
  /** Drop recent-list entries whose path matches (after a rename or delete). */
  onForget: (match: (path: string) => boolean) => void;
}

/** What is being renamed: a horse (by path) or a stall (by name), and the text typed so far. */
interface Renaming {
  kind: "horse" | "stall";
  id: string;
  text: string;
}

/** A stall's own name, the last part of its path: "Astronomy/Moons" → "Moons". */
const leaf = (stall: string): string => stall.slice(stall.lastIndexOf("/") + 1);
/** The stall a stall sits in ("" for the top level): "Astronomy/Moons" → "Astronomy". */
const parentOf = (stall: string): string => (stall.includes("/") ? stall.slice(0, stall.lastIndexOf("/")) : "");
/**
 * Is the file at `path` somewhere inside `stall`? A plain text check, so it can
 * say yes for a same-named folder elsewhere; it's only used to refuse an action
 * on the open horse, where a wrong yes is harmless.
 */
const isInside = (path: string, stall: string): boolean => path.includes(`/${stall}/`);

function SideButton(props: { icon: IconName; label: string; onClick: () => void }) {
  return (
    <button type="button" className="start__side-btn" onClick={props.onClick}>
      <Icon name={props.icon} />
      {props.label}
    </button>
  );
}

export function StartCenter({ files, recentPaths, onOpen, onNew, onClose, currentPath, onForget }: Props) {
  // The stalls at the level you're looking at (full paths), and which level they belong to.
  const [stallsAt, setStallsAt] = useState<{ key: string; list: string[] }>({ key: "", list: [] });
  // How many horses each stall holds (shown on its tile).
  const [counts, setCounts] = useState<Record<string, number>>({});
  // Where you've been. `trail[at]` is where you are; Back and Forward move `at`.
  const [trail, setTrail] = useState<Place[]>([null]);
  const [at, setAt] = useState(0);
  const place = trail[at] ?? null;
  const [query, setQuery] = useState("");
  // The horses last read for a stall, and which stall they belong to (so we know when they're stale).
  const [loaded, setLoaded] = useState<{ key: string; cards: NoteCard[]; failed: number } | null>(null);
  const [recent, setRecent] = useState<NoteCard[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [naming, setNaming] = useState<string | null>(null); // text in the "new stall" box, or null when closed
  const [problem, setProblem] = useState<string | null>(null);

  // Bumped after a rename or delete, so the lists are read again.
  const [version, setVersion] = useState(0);
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const [renaming, setRenaming] = useState<Renaming | null>(null);
  // Dragging a horse: `drag` once the mouse has moved far enough to count as one.
  // `over` is the stall under the mouse ("" is "All stalls", the top level).
  const [drag, setDrag] = useState<{ card: NoteCard; x: number; y: number; over: string | null } | null>(null);
  const justDragged = useRef(false); // so the click that ends a drag doesn't also select the card
  // The telling-off shown after making a stall inside a stall, or null.
  const [scolding, setScolding] = useState<Scolding | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);

  const go = (to: Place) => {
    if (to === place) return;
    setTrail([...trail.slice(0, at + 1), to]); // going somewhere new drops the Forward history
    setAt(at + 1);
    setQuery("");
    setSelected(null);
  };
  const step = (by: -1 | 1) => {
    setAt(at + by);
    setQuery("");
    setSelected(null);
  };

  const refreshStalls = () => {
    const here = place ?? "";
    return files
      .listStalls(here)
      .then((names) => setStallsAt({ key: here, list: names.map((n) => (here ? `${here}/${n}` : n)) }))
      .catch((err: unknown) => console.warn("Could not list stalls", err));
  };
  useEffect(() => void refreshStalls(), [place, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const stalls = stallsAt.key === (place ?? "") ? stallsAt.list : [];

  // Count the horses in each stall.
  const stallsKey = stalls.join("\n");
  useEffect(() => {
    let cancelled = false;
    Promise.all(stalls.map(async (n) => [n, (await files.listNotes(n)).length] as const))
      .then((pairs) => !cancelled && setCounts(Object.fromEntries(pairs)))
      .catch((err: unknown) => console.warn("Could not count the horses", err));
    return () => {
      cancelled = true;
    };
  }, [files, stallsKey, version]); // eslint-disable-line react-hooks/exhaustive-deps

  // Read the horses in the stall you're inside.
  useEffect(() => {
    let cancelled = false;
    const key = place ?? ROOT;
    (async () => {
      // At the top level these are the loose horses: the ones in no stall yet.
      const result = await loadCards(files, place === null ? await files.listLooseNotes() : await files.listNotes(place));
      if (!cancelled) setLoaded({ key, cards: result.cards, failed: result.failed.length });
    })().catch((err: unknown) => {
      console.warn("Could not read the horses", err);
      if (!cancelled) setLoaded({ key, cards: [], failed: 0 });
    });
    return () => {
      cancelled = true;
    };
  }, [files, place, version]);

  // The names for the recent list on the left.
  const recentKey = recentPaths.slice(0, RECENT_SHOWN).join("\n");
  useEffect(() => {
    let cancelled = false;
    loadCards(files, recentPaths.slice(0, RECENT_SHOWN))
      .then((r) => !cancelled && setRecent(sortRecent(r.cards, recentPaths)))
      .catch((err: unknown) => console.warn("Could not read the recent horses", err));
    return () => {
      cancelled = true;
    };
    // recentKey stands for recentPaths (a new array each render, same contents).
  }, [files, recentKey, version]); // eslint-disable-line react-hooks/exhaustive-deps

  const listKey = place ?? ROOT;
  const loading = loaded?.key !== listKey;
  const failed = loaded?.key === listKey ? loaded.failed : 0;
  const horses = useMemo(
    () => (loaded?.key === listKey ? sortCards(filterCards(loaded.cards, query), "modified") : []),
    [loaded, listKey, query],
  );
  const shownStalls = stalls.filter((n) => leaf(n).toLowerCase().includes(query.trim().toLowerCase()));

  const open = async (path: string | null) => {
    if (await onOpen(path)) onClose();
  };

  // Keys while the Start Center is up. Esc goes back to the note; Return opens
  // the selected card (clicking a button doesn't focus it on macOS, so we can't
  // rely on the card having the keyboard). A layout effect, so the keys work
  // from the very first frame the barn is visible.
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      const typing = e.target instanceof HTMLInputElement;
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

  const makeStall = async () => {
    const checked = validateStallName(naming ?? "");
    if (!checked.ok) return setProblem(checked.reason);
    try {
      await files.createStall(checked.name, place ?? "");
    } catch (err) {
      return setProblem(err instanceof Error ? err.message : String(err));
    }
    setNaming(null);
    setProblem(null);
    await refreshStalls();
    // A stall made inside a stall is allowed, but horse owns its opinions (D-023).
    if (place !== null) setScolding(scold());
    go(place === null ? checked.name : `${place}/${checked.name}`); // step inside the stall you just built
  };

  const showMenu = (e: React.MouseEvent, items: MenuItem[]) => {
    e.preventDefault();
    e.stopPropagation(); // a card's menu, not the background's
    setMenu({ x: e.clientX, y: e.clientY, items });
  };
  const newHorse = () =>
    void onNew(place ?? undefined).then((ok) => {
      if (ok) onClose();
    });
  const backgroundMenu = (e: React.MouseEvent) =>
    e.target instanceof HTMLInputElement || // keep the normal copy/paste menu in a text box
    showMenu(e, [
      { label: "New horse", onClick: newHorse },
      { label: "New stall", onClick: () => setNaming("") },
    ]);

  /** Run a rename or delete, and say plainly if it goes wrong. */
  const attempt = async (job: () => Promise<void>) => {
    try {
      await job();
      setVersion((v) => v + 1);
    } catch (err) {
      await files.showError(err instanceof Error ? err.message : String(err));
    }
  };
  const isOpenHorse = (path: string) => path === currentPath;
  const refuseOpen = (name: string) =>
    files.showError(`“${name}” is open in the editor. Open a different horse first, then try again.`);

  const deleteHorse = (c: NoteCard) => {
    if (isOpenHorse(c.path)) return void refuseOpen(c.name);
    void files.confirm(`Delete “${c.name}”? This can’t be undone.`, "Delete").then((yes) => {
      if (!yes) return;
      void attempt(async () => {
        await files.remove(c.path);
        onForget((p) => p === c.path);
        if (selected === c.path) setSelected(null);
      });
    });
  };
  const deleteStall = (name: string) => {
    if (currentPath && isInside(currentPath, name)) return void refuseOpen(leaf(name));
    void files.confirm(`Delete the stall “${leaf(name)}”? It has to be empty. This can’t be undone.`, "Delete").then((yes) => {
      if (!yes) return;
      void attempt(async () => {
        await files.removeStall(name);
        await refreshStalls();
      });
    });
  };
  /**
   * Press on a horse card and move the mouse to drag it onto a stall tile (into
   * that stall) or onto "All stalls" in the trail (out of its stall). Done with
   * plain pointer events rather than HTML drag-and-drop, which the app's web
   * view handles badly.
   */
  const startDrag = (e: React.PointerEvent, card: NoteCard) => {
    if (e.button !== 0 || renaming !== null) return;
    const from = { x: e.clientX, y: e.clientY };
    let dragging = false;
    const targetAt = (x: number, y: number): string | null => {
      const t = document.elementFromPoint(x, y)?.closest("[data-drop]");
      const name = t?.getAttribute("data-drop") ?? null;
      return name === place ? null : name; // dropping where it already is does nothing
    };
    const move = (ev: PointerEvent) => {
      if (!dragging && Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < 6) return;
      dragging = true;
      setDrag({ card, x: ev.clientX, y: ev.clientY, over: targetAt(ev.clientX, ev.clientY) });
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (!dragging) return;
      justDragged.current = true;
      setTimeout(() => (justDragged.current = false), 0);
      setDrag(null);
      const to = ev.type === "pointerup" ? targetAt(ev.clientX, ev.clientY) : null;
      if (to !== null) moveHorse(card, to);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const moveHorse = (c: NoteCard, to: string) => {
    if (isOpenHorse(c.path)) return void refuseOpen(c.name);
    void attempt(async () => {
      await files.moveNote(c.path, to);
      onForget((p) => p === c.path);
      if (selected === c.path) setSelected(null);
      await refreshStalls();
    });
  };
  /** The right-click menu for a horse, wherever it is shown. */
  const horseMenu = (c: NoteCard): MenuItem[] => [
    { label: "Open", onClick: () => void open(c.path) },
    { label: "Rename", onClick: () => startRename("horse", c.path, c.name) },
    ...stalls.map((n) => ({ label: `Move to ${leaf(n)}`, onClick: () => moveHorse(c, n) })),
    ...(place === null ? [] : [{ label: "Move out of this stall", onClick: () => moveHorse(c, parentOf(place)) }]),
    { label: "Delete", onClick: () => deleteHorse(c) },
  ];
  const startRename = (kind: Renaming["kind"], id: string, text: string) => {
    const open = kind === "horse" ? isOpenHorse(id) : currentPath !== null && isInside(currentPath, id);
    if (open) return void refuseOpen(text);
    setRenaming({ kind, id, text });
  };
  const finishRename = () => {
    const r = renaming;
    if (!r) return;
    void attempt(async () => {
      if (r.kind === "horse") {
        const to = await files.renameNote(r.id, r.text);
        onForget((p) => p === r.id);
        if (selected === r.id) setSelected(to);
      } else {
        await files.renameStall(r.id, r.text);
        onForget((p) => isInside(p, r.id));
        await refreshStalls();
      }
      setRenaming(null);
    }).then(() => undefined);
  };
  /** The name box that replaces a label while renaming. */
  const renameBox = (className: string) => (
    <input
      autoFocus
      className={`${className} rename`}
      aria-label="New name"
      value={renaming?.text ?? ""}
      onFocus={(e) => e.currentTarget.select()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onChange={(e) => setRenaming(renaming && { ...renaming, text: e.target.value })}
      onBlur={() => setRenaming(null)}
      onKeyDown={(e) => {
        if (e.key === "Enter") finishRename();
        if (e.key === "Escape") {
          e.stopPropagation(); // stop renaming, not leave the barn
          setRenaming(null);
        }
      }}
    />
  );

  const emptyHorses = query ? "No horses match your search." : "There are no horses in this stall yet.";

  return (
    <div className={drag ? "start start--dragging" : "start"} role="dialog" aria-label="Barn" ref={root} tabIndex={-1}>
      <aside className="start__side">
        {/* The real wordmark (orange θ), inlined like the top bar's so it follows the theme. */}
        <div className="start__brand" role="img" aria-label="horse" dangerouslySetInnerHTML={{ __html: wordmark }} />
        <SideButton icon="folder" label="Open File" onClick={() => void open(null)} />
        <div className="start__rule" />
        <SideButton
          icon="document"
          label="New horse"
          onClick={newHorse}
        />
        <SideButton icon="stall" label="New stall" onClick={() => setNaming(naming === null ? "" : null)} />
        {naming !== null && (
          <div className="start__naming">
            <input
              autoFocus
              aria-label="Stall name"
              placeholder="Stall name"
              value={naming}
              onChange={(e) => {
                setNaming(e.target.value);
                setProblem(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") void makeStall();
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
        <div className="start__rule" />
        <div className="start__heading">Recent horses</div>
        {recent.length === 0 && <div className="start__none">No recent horses yet.</div>}
        {recent.map((c) => (
          <button
            key={c.path}
            type="button"
            className="start__recent"
            title={c.path}
            onClick={() => void open(c.path)}
            onContextMenu={(e) => showMenu(e, [{ label: "Open", onClick: () => void open(c.path) }])}
          >
            <Icon name="document" />
            <span className="user-text">{c.name}</span>
          </button>
        ))}
      </aside>

      <main className="start__main" onContextMenu={backgroundMenu}>
        <div className="start__bar">
          <button type="button" className="start__nav" aria-label="Back" disabled={at === 0} onClick={() => step(-1)}>
            <Icon name="back" />
          </button>
          <button
            type="button"
            className="start__nav"
            aria-label="Forward"
            disabled={at >= trail.length - 1}
            onClick={() => step(1)}
          >
            <Icon name="forward" />
          </button>
          <nav className="start__crumbs" aria-label="Where you are">
            <button
              type="button"
              className={drag?.over === "" ? "start__crumb start__crumb--drop" : "start__crumb"}
              data-drop={place === null ? undefined : ""}
              disabled={place === null}
              onClick={() => go(null)}
            >
              All stalls
            </button>
            {/* One step per stall on the way down; each one you're not in is a link and a drop target. */}
            {(place ?? "")
              .split("/")
              .filter(Boolean)
              .map((name, i, parts) => {
                const path = parts.slice(0, i + 1).join("/");
                const here = i === parts.length - 1;
                return (
                  <span key={path} className="start__step">
                    <span className="start__sep">›</span>
                    {here ? (
                      <span className="start__crumb start__crumb--here user-text">{name}</span>
                    ) : (
                      <button
                        type="button"
                        className={drag?.over === path ? "start__crumb start__crumb--drop user-text" : "start__crumb user-text"}
                        data-drop={path}
                        onClick={() => go(path)}
                      >
                        {name}
                      </button>
                    )}
                  </span>
                );
              })}
          </nav>
          <label className="start__search">
            <Icon name="search" />
            <input
              aria-label="Search"
              placeholder={place === null ? "Search stalls" : "Search horses and formulas"}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>

        <div
          className="start__grid"
          aria-label={place === null ? "Stalls and loose horses" : `Inside ${leaf(place)}`}
        >
          {/* Stall tiles first (the stalls at this level), then the horses here. */}
          {shownStalls.map((n) => (
              <button
                key={n}
                type="button"
                className={drag?.over === n ? "stall stall--drop" : "stall"}
                data-drop={n}
                onClick={() => renaming?.id !== n && go(n)}
                onContextMenu={(e) =>
                  showMenu(e, [
                    { label: "Open", onClick: () => go(n) },
                    { label: "Rename", onClick: () => startRename("stall", n, leaf(n)) },
                    { label: "Delete", onClick: () => deleteStall(n) },
                  ])
                }
              >
                <span className="stall__door" aria-hidden="true">
                  <span className="stall__top" />
                  <Icon name="stall" />
                </span>
                {renaming?.kind === "stall" && renaming.id === n ? (
                  renameBox("stall__name")
                ) : (
                  <span className="stall__name user-text">{leaf(n)}</span>
                )}
                <span className="stall__count">
                  {counts[n] === undefined ? "" : counts[n] === 1 ? "1 horse" : `${counts[n]} horses`}
                </span>
              </button>
            ))}
          {horses.map((c) => (
              <button
                key={c.path}
                type="button"
                className={c.path === selected ? "card card--selected" : "card"}
                title={`${c.path}\nModified ${new Date(c.modified).toLocaleString()}`}
                onPointerDown={(e) => startDrag(e, c)}
                onClick={(e) => {
                  if (justDragged.current) return;
                  e.currentTarget.focus(); // macOS doesn't focus a button on click
                  setSelected(c.path);
                }}
                onDoubleClick={() => renaming === null && void open(c.path)}
                onContextMenu={(e) => {
                  setSelected(c.path);
                  showMenu(e, horseMenu(c));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && renaming === null) void open(c.path);
                }}
              >
                <span className="card__page user-text" aria-hidden="true">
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
                {renaming?.kind === "horse" && renaming.id === c.path ? (
                  renameBox("card__name")
                ) : (
                  <span className="card__name user-text">{c.name}</span>
                )}
              </button>
          ))}
          {!loading && place === null && shownStalls.length === 0 && horses.length === 0 && (
            <div className="start__empty">
              {query ? "No stalls or horses match your search." : "Nothing here yet. Make a horse or a stall."}
            </div>
          )}
          {!loading && place !== null && shownStalls.length === 0 && horses.length === 0 && (
            <div className="start__empty">{emptyHorses}</div>
          )}
        </div>
        {failed > 0 && (
          <div className="start__footer">
            {failed === 1 ? "1 horse couldn’t be read and isn’t shown." : `${failed} horses couldn’t be read and aren’t shown.`}
          </div>
        )}
      </main>
      {drag && (
        <div className="drag-ghost user-text" style={{ left: drag.x + 8, top: drag.y + 8 }} aria-hidden="true">
          {drag.card.name}
        </div>
      )}
      {scolding && <ScoldDialog scolding={scolding} onClose={() => setScolding(null)} />}
      {menu && <ContextMenu x={menu.x} y={menu.y} items={menu.items} onClose={closeMenu} />}
    </div>
  );
}

/** Puts the loaded recent cards back in the order of the recent list (loading may reorder them). */
function sortRecent(cards: NoteCard[], order: string[]): NoteCard[] {
  return [...cards].sort((a, b) => order.indexOf(a.path) - order.indexOf(b.path));
}
