// The barn (design/mockups/Library.dc.html, "Start Center"): where you pick a horse.
// It's all visual, with no menus. At each level you see the stalls (folders)
// and then the horses (notes) as miniatures of their first page. At the top
// there is one obvious way back in: "Pick up where you left off". Typing
// searches every stall. Back and Forward walk through where you've been.
// Everything works from the keyboard: arrows, Return, ⌘⌫, or just type.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { loadPlaces, movedPlace, savePlaces } from "../app/places";
import type { FileBackend } from "../io/files";
import { ago, searchCards, sortCards, type NoteCard, type SortOrder } from "../io/library";
import { validateStallName } from "../io/stalls";
import wordmark from "../assets/horse-wordmark.svg?raw";
import symbol from "../../design/horse-symbol-mark.svg?raw";
import { isArrow, nextItem } from "./barn/arrows";
import { Line } from "./barn/Line";
import { Thumbnail } from "./barn/Thumbnail";
import { useBarnNotes } from "./barn/useBarnNotes";
import { ContextMenu, type MenuItem } from "./ContextMenu";
import { ScoldDialog } from "./ScoldDialog";
import { scold, type Scolding } from "./scolding";
import { Icon, type IconName } from "./icons";
import "./StartCenter.css";
import { isDeleteKey, keyText, TRASH } from "../platform";

/**
 * Where you are: null is the top level; a string is the stall you're inside,
 * as a path under ~/Documents/horse ("Astronomy", or "Astronomy/Moons" for a
 * stall in a stall).
 */
type Place = string | null;

/** How many recent horses the left side lists. */
const RECENT_SHOWN = 8;

/** Search results drawn at once; more than this and you should type another word. */
const HITS_SHOWN = 80;

const SORT_KEY = "horse.barnSort";
const savedSort = (): SortOrder => (localStorage.getItem(SORT_KEY) === "name" ? "name" : "modified");
const horseCount = (n: number): string => (n === 1 ? "1 horse" : `${n} horses`);
const shortDate = (iso: string): string => {
  const then = Date.parse(iso);
  return Number.isFinite(then) ? ago(then) : "";
};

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
  /** New from template (the button is shown only when this is given). */
  onTemplates?: () => void;
  /** Save unsaved typing before the files are read. */
  onSave?: () => Promise<void>;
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
const isInside = (path: string, stall: string): boolean => path.replace(/\\/g, "/").includes(`/${stall}/`);

function SideButton(props: { icon: IconName; label: string; onClick: () => void }) {
  return (
    <button type="button" className="start__side-btn" onClick={props.onClick}>
      <Icon name={props.icon} />
      {props.label}
    </button>
  );
}

export function StartCenter(props: Props) {
  const { files, recentPaths, onOpen, onNew, onClose, currentPath, onForget, onTemplates, onSave } = props;
  // Where you've been. `trail[at]` is where you are; Back and Forward move `at`.
  const [trail, setTrail] = useState<Place[]>([null]);
  const [at, setAt] = useState(0);
  const place = trail[at] ?? null;
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortOrder>(savedSort);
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

  // Where you were in each note, for "Pick up where you left off".
  const places = loadPlaces();
  const recentShown = recentPaths.slice(0, RECENT_SHOWN);
  const extra = places.last && !recentShown.includes(places.last) ? [...recentShown, places.last] : recentShown;
  const here = place ?? "";
  const barn = useBarnNotes(files, version, here, extra, onSave);

  const listed = barn.stalls !== null;
  const stalls = (barn.stalls ?? []).filter((n) => parentOf(n) === here);
  const inBarn = useMemo(
    () => Object.values(barn.paths).flatMap((list) => list.flatMap((p) => (barn.cards[p] ? [barn.cards[p]] : []))),
    [barn.paths, barn.cards],
  );
  const herePaths = barn.paths[here] ?? [];
  const horses = sortCards(
    herePaths.flatMap((p) => (barn.cards[p] ? [barn.cards[p]] : [])),
    sort,
  );
  const failed = herePaths.filter((p) => barn.failed.includes(p)).length;
  const total = place === null ? Object.values(barn.paths).reduce((n, list) => n + list.length, 0) : herePaths.length;
  const recent = recentShown.flatMap((p) => (barn.cards[p] ? [barn.cards[p]] : []));
  const lastPath = places.last && barn.cards[places.last] ? places.last : recentShown.find((p) => barn.cards[p]);
  const last = place === null && lastPath ? barn.cards[lastPath] : undefined;
  const lastPlace = lastPath ? places.notes[lastPath] : undefined;

  const searching = query.trim() !== "";
  const groups = useMemo(() => searchCards(inBarn, query), [inBarn, query]);
  const found = groups.reduce((n, g) => n + g.hits.length, 0);
  const foundStalls = searching
    ? (barn.stalls ?? []).filter((n) => leaf(n).toLowerCase().includes(query.trim().toLowerCase()))
    : [];
  const empty = listed && stalls.length === 0 && herePaths.length === 0;

  const sortBy = (next: SortOrder) => {
    setSort(next);
    localStorage.setItem(SORT_KEY, next);
  };
  /** Re-read the lists after something changed on disk. */
  const reread = () => setVersion((v) => v + 1);

  const open = async (path: string | null) => {
    if (await onOpen(path)) onClose();
  };

  const root = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const items = () => Array.from(root.current?.querySelectorAll<HTMLElement>("[data-nav]") ?? []);
  // Take the keyboard when this opens, so keys can't go to the page underneath.
  useEffect(() => root.current?.focus(), []);
  // Once the last note is read, put the keyboard on it: Return takes you back.
  const pickUp = useRef<HTMLButtonElement>(null);
  const hasLast = last !== undefined;
  useEffect(() => {
    if (hasLast && document.activeElement === root.current) pickUp.current?.focus();
  }, [hasLast]);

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
    reread();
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
      reread();
    } catch (err) {
      await files.showError(err instanceof Error ? err.message : String(err));
    }
  };
  const isOpenHorse = (path: string) => path === currentPath;
  const refuseOpen = (name: string) =>
    files.showError(`“${name}” is open in the editor. Open a different horse first, then try again.`);

  const deleteHorse = (c: NoteCard) => {
    if (isOpenHorse(c.path)) return void refuseOpen(c.name);
    void files.confirm(`Delete “${c.name}”? It moves to the ${TRASH}.`, "Delete").then((yes) => {
      if (!yes) return;
      void attempt(async () => {
        await files.trash(c.path);
        onForget((p) => p === c.path);
        if (selected === c.path) setSelected(null);
        root.current?.focus();
      });
    });
  };
  const deleteStall = (name: string) => {
    if (currentPath && isInside(currentPath, name)) return void refuseOpen(leaf(name));
    void files.confirm(`Delete the stall “${leaf(name)}”? It has to be empty. It moves to the ${TRASH}.`, "Delete").then((yes) => {
      if (!yes) return;
      void attempt(async () => {
        await files.removeStall(name);
        root.current?.focus();
      });
    });
  };
  // Keys while the barn is up. A layout effect, so they work from the very
  // first frame it's visible.
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A dialog or menu over the barn has the keyboard.
      if (document.querySelector(".modal, .scold, .ctxmenu")) return;
      const inSearch = e.target === search.current;
      const typing = e.target instanceof HTMLInputElement;
      if (e.key === "Escape") {
        if (!query) return onClose();
        setQuery("");
        return root.current?.focus();
      }
      if (typing && !inSearch) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (isArrow(e.key) && !e.metaKey && !e.altKey && !e.ctrlKey) {
        // In the search box only ↓ leaves it; the others move the text caret.
        if (inSearch && e.key !== "ArrowDown") return;
        const list = items();
        const from = target ? list.indexOf(target) : -1;
        const to = list[nextItem(list.map((el) => el.getBoundingClientRect()), from, e.key)];
        if (!to) return;
        e.preventDefault();
        to.focus();
        return to.scrollIntoView({ block: "nearest" });
      }
      if (isDeleteKey(e) && !inSearch) {
        const card = barn.cards[target?.dataset.path ?? selected ?? ""];
        if (target?.dataset.stall) deleteStall(target.dataset.stall);
        else if (card) deleteHorse(card);
        return;
      }
      if (e.key === "Enter") {
        if (inSearch) return items()[0]?.click();
        if (target instanceof HTMLButtonElement) return; // the button does it
        const path = selected ?? lastPath;
        if (path) void open(path);
        return;
      }
      // Just start typing to search.
      const letter = e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey;
      if (letter && !typing && (query || e.key !== " ")) {
        e.preventDefault();
        setQuery(query + e.key);
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }); // every render: it reads the latest state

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
      return name === card.stall ? null : name; // dropping where it already is does nothing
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
      const moved = await files.moveNote(c.path, to);
      savePlaces(movedPlace(loadPlaces(), c.path, moved));
      onForget((p) => p === c.path);
      if (selected === c.path) setSelected(null);
    });
  };
  /** The right-click menu for a horse, wherever it is shown. */
  const horseMenu = (c: NoteCard): MenuItem[] => [
    { label: "Open", onClick: () => void open(c.path) },
    ...(searching
      ? [{ label: "Show in its stall", onClick: () => go(c.stall || null) }]
      : [
          { label: "Rename", onClick: () => startRename("horse", c.path, c.name) },
          ...stalls.map((n) => ({ label: `Move to ${leaf(n)}`, onClick: () => moveHorse(c, n) })),
          ...(place === null ? [] : [{ label: "Move out of this stall", onClick: () => moveHorse(c, parentOf(place)) }]),
        ]),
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
        savePlaces(movedPlace(loadPlaces(), r.id, to));
        onForget((p) => p === r.id);
        if (selected === r.id) setSelected(to);
      } else {
        await files.renameStall(r.id, r.text);
        const to = parentOf(r.id) ? `${parentOf(r.id)}/${r.text.trim()}` : r.text.trim();
        // Where you were in the notes inside goes with them.
        savePlaces(
          Object.keys(loadPlaces().notes)
            .filter((p) => isInside(p, r.id))
            .reduce((all, p) => movedPlace(all, p, p.replace(`/${r.id}/`, `/${to}/`)), loadPlaces()),
        );
        onForget((p) => isInside(p, r.id));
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

  const horseCard = (c: NoteCard) => (
    <button
      key={c.path}
      type="button"
      data-nav
      data-path={c.path}
      className={c.path === selected ? "card card--selected" : "card"}
      aria-label={c.name}
      title={`${c.path}\nModified ${new Date(c.modified).toLocaleString()}`}
      onPointerDown={(e) => startDrag(e, c)}
      onFocus={() => setSelected(c.path)}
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
        if (e.key === "Enter" && renaming === null) {
          e.preventDefault();
          void open(c.path);
        }
      }}
    >
      <Thumbnail card={c} />
      {renaming?.kind === "horse" && renaming.id === c.path ? (
        renameBox("card__name")
      ) : (
        <span className="card__name user-text">{c.name}</span>
      )}
      <span className="card__date">{shortDate(c.modified)}</span>
    </button>
  );

  const stallTile = (n: string) => (
    <button
      key={n}
      type="button"
      data-nav
      data-stall={n}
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
      <Icon name="stall" />
      {renaming?.kind === "stall" && renaming.id === n ? (
        renameBox("stall__name")
      ) : (
        <span className="stall__name user-text">{searching ? n : leaf(n)}</span>
      )}
      <span className="stall__count">{horseCount(barn.paths[n]?.length ?? 0)}</span>
    </button>
  );

  // Each group with only as many hits as still fit on the screen's budget.
  const drawn = groups.map((group, i) => {
    const before = groups.slice(0, i).reduce((n, g) => n + g.hits.length, 0);
    return { stall: group.stall, hits: group.hits.slice(0, Math.max(0, HITS_SHOWN - before)) };
  });
  const results = (
    <>
      {foundStalls.length > 0 && <div className="start__stalls">{foundStalls.map(stallTile)}</div>}
      {drawn.map((group) => {
        if (group.hits.length === 0) return null;
        return (
          <section key={group.stall} className="start__section" aria-label={group.stall || "Loose horses"}>
            <h2 className={group.stall ? "start__label user-text" : "start__label"}>{group.stall || "Loose horses"}</h2>
            {group.hits.map(({ card, line }) => (
              <button
                key={card.path}
                type="button"
                data-nav
                data-path={card.path}
                className="hit"
                onClick={() => void open(card.path)}
                onContextMenu={(e) => showMenu(e, horseMenu(card))}
              >
                <span className="hit__name user-text">{card.name}</span>
                <span className="hit__line user-text">
                  <Line line={line} />
                </span>
                <span className="hit__date">{shortDate(card.modified)}</span>
              </button>
            ))}
          </section>
        );
      })}
      {found > HITS_SHOWN && <p className="start__more">{found - HITS_SHOWN} more. Type another word to narrow it down.</p>}
      {found === 0 && foundStalls.length === 0 && (
        <p className="start__more">{barn.complete ? "No stalls or horses match your search." : "Searching…"}</p>
      )}
    </>
  );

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
        {onTemplates && <SideButton icon="document" label="New from template" onClick={onTemplates} />}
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
        {recent.length === 0 && (barn.complete || recentShown.length === 0) && (
          <div className="start__none">No recent horses yet.</div>
        )}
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
          <span className="start__total">
            {!listed ? "" : searching ? `${found} found` : horseCount(total)}
          </span>
          <span className="start__sort" role="group" aria-label="Sort horses by">
            <button type="button" aria-pressed={sort === "modified"} onClick={() => sortBy("modified")}>
              Date
            </button>
            <button type="button" aria-pressed={sort === "name"} onClick={() => sortBy("name")}>
              Name
            </button>
          </span>
          <label className="start__search">
            <Icon name="search" />
            <input
              ref={search}
              aria-label="Search"
              placeholder="Search every stall"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>

        <div className="start__grid" aria-label={place === null ? "Stalls and loose horses" : `Inside ${leaf(place)}`}>
          {searching ? (
            results
          ) : (
            <>
              {last && (
                <button
                  ref={pickUp}
                  type="button"
                  data-nav
                  data-path={last.path}
                  className="pickup"
                  onClick={() => void open(last.path)}
                  onContextMenu={(e) => showMenu(e, [{ label: "Open", onClick: () => void open(last.path) }])}
                >
                  <span className="pickup__label">Pick up where you left off</span>
                  <span className="pickup__row">
                    <span className="pickup__name user-text">{last.name}</span>
                    <span className="pickup__facts">
                      {last.stall && <span className="user-text">{last.stall}</span>}
                      {lastPlace?.heading && (
                        <span>
                          under <span className="user-text">{lastPlace.heading}</span>
                        </span>
                      )}
                      <span>{lastPlace?.at ? ago(lastPlace.at) : shortDate(last.modified)}</span>
                    </span>
                    <span className="pickup__key" aria-hidden="true">
                      {keyText("Return ↵")}
                    </span>
                  </span>
                </button>
              )}
              {stalls.length > 0 && (
                <section className="start__section" aria-label="Stalls">
                  <h2 className="start__label">Stalls</h2>
                  <div className="start__stalls">{stalls.map(stallTile)}</div>
                </section>
              )}
              {horses.length > 0 && (
                <section className="start__section" aria-label="Horses">
                  <h2 className="start__label">{place === null ? "Loose horses" : "Horses"}</h2>
                  <div className="start__cards">{horses.map(horseCard)}</div>
                </section>
              )}
              {empty && (
                <div className="start__empty">
                  <div className="start__mark" aria-hidden="true" dangerouslySetInnerHTML={{ __html: symbol }} />
                  <p className="start__empty-title">
                    {place === null ? "Nothing here yet." : "There are no horses in this stall yet."}
                  </p>
                  <p>
                    {place === null
                      ? "Make a new horse and start typing, or a stall to keep them in."
                      : "Make one here, or drag a horse onto this stall."}
                  </p>
                  <p className="start__empty-actions">
                    <button type="button" onClick={newHorse}>
                      Make a horse
                    </button>
                    {place === null && (
                      <button type="button" onClick={() => setNaming("")}>
                        Make a stall
                      </button>
                    )}
                  </p>
                </div>
              )}
            </>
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
