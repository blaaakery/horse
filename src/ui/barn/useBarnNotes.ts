// Everything in the barn: the stall tree and a card for every horse. Listing
// folders is quick, so the stalls appear at once; notes are then read a few at
// a time, the ones you're looking at first, so 100+ notes never freeze the
// screen. Unchanged notes come from the cache (library.ts).
import { useEffect, useRef, useState } from "react";
import type { FileBackend } from "../../io/files";
import { cachedCard, type NoteCard } from "../../io/library";

export interface Barn {
  /** Every stall as a path, or null while they're being listed. */
  stalls: string[] | null;
  /** Note paths by stall ("" = loose). */
  paths: Record<string, string[]>;
  cards: Record<string, NoteCard>;
  /** Paths that couldn't be read. */
  failed: string[];
  /** All cards have been read. */
  complete: boolean;
}

const EMPTY: Barn = { stalls: null, paths: {}, cards: {}, failed: [], complete: false };
const AT_ONCE = 12;

async function walk(files: FileBackend): Promise<{ stalls: string[]; paths: Record<string, string[]> }> {
  const stalls: string[] = [];
  const paths: Record<string, string[]> = { "": await files.listLooseNotes() };
  const visit = async (parent: string): Promise<void> => {
    for (const name of await files.listStalls(parent)) {
      const stall = parent ? `${parent}/${name}` : name;
      stalls.push(stall);
      paths[stall] = await files.listNotes(stall);
      await visit(stall);
    }
  };
  await visit("");
  return { stalls, paths };
}

/** `extra` are files outside the barn that still need a card (recent horses). */
export function useBarnNotes(
  files: FileBackend,
  version: number,
  here: string,
  extra: string[],
  before?: () => Promise<void>,
): Barn {
  const [barn, setBarn] = useState<Barn>(EMPTY);
  const latest = useRef({ here, extra, before });
  useEffect(() => {
    latest.current = { here, extra, before };
  });
  const extraKey = extra.join("\n");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Unsaved typing goes to disk first, so the miniatures are true.
      await latest.current.before?.().catch(() => undefined);
      const listing = await walk(files);
      if (cancelled) return;
      setBarn((old) => ({ ...old, ...listing, complete: false }));

      const inBarn = new Map(Object.entries(listing.paths).flatMap(([stall, list]) => list.map((p) => [p, stall] as const)));
      const outside = latest.current.extra.filter((p) => !inBarn.has(p));
      const first = [...latest.current.extra, ...(listing.paths[latest.current.here] ?? [])];
      const queue = [...new Set([...first.filter((p) => inBarn.has(p)), ...outside, ...inBarn.keys()])];
      const cards: Record<string, NoteCard> = {};
      const failed: string[] = [];
      for (let i = 0; i < queue.length; i += AT_ONCE) {
        await Promise.all(
          queue.slice(i, i + AT_ONCE).map(async (path) => {
            const stall = inBarn.get(path);
            const card = await cachedCard(files, path, stall ?? path.split(/[\\/]/).slice(-2, -1)[0] ?? "");
            if (card) cards[path] = card;
            else if (stall !== undefined) failed.push(path);
          }),
        );
        if (cancelled) return;
        const complete = i + AT_ONCE >= queue.length;
        // Once everything is read, forget cards of notes that are gone.
        setBarn((old) => ({ ...listing, cards: complete ? { ...cards } : { ...old.cards, ...cards }, failed: [...failed], complete }));
        await new Promise((resolve) => setTimeout(resolve)); // let the screen draw
      }
      if (queue.length === 0) setBarn({ ...listing, cards: {}, failed: [], complete: true });
    })().catch((err: unknown) => {
      console.warn("Could not read the barn", err);
      if (!cancelled) setBarn((old) => ({ ...old, stalls: old.stalls ?? [], complete: true }));
    });
    return () => {
      cancelled = true;
    };
  }, [files, version, extraKey]);

  return barn;
}
