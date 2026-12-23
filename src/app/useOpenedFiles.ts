// Notes opened from outside (double-clicked in Finder, or dropped on the Dock
// icon). Rust holds the paths until we ask (src-tauri/src/opened.rs), so this
// works whether horse was already running or was started by that click.
import { useEffect, useRef } from "react";
import { inTauri } from "./inTauri";

export function useOpenedFiles(ready: boolean, open: (path: string) => void): void {
  const latest = useRef(open);
  useEffect(() => {
    latest.current = open;
  });
  useEffect(() => {
    if (!ready || !inTauri()) return;
    let gone = false;
    let unlisten: (() => void) | undefined;
    (async () => {
      const [{ listen }, { invoke }] = await Promise.all([
        import("@tauri-apps/api/event"),
        import("@tauri-apps/api/core"),
      ]);
      const take = async () => {
        const paths = await invoke<string[]>("take_opened");
        paths.forEach((path) => latest.current(path));
      };
      const off = await listen("horse://opened", () => void take());
      if (gone) return off();
      unlisten = off;
      await take(); // whatever arrived before we were listening
    })().catch((err: unknown) => console.error("Could not watch for opened files", err));
    return () => {
      gone = true;
      unlisten?.();
    };
  }, [ready]);
}
