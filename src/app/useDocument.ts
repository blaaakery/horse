// Connects the open note (DocumentSession) to the editor, the window title,
// the File menu and closing the window.
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Editor } from "@tiptap/react";
import { DocumentSession, type SessionState } from "../io/documentSession";
import { getFileBackend } from "../io/files";
import { version as APP_VERSION } from "../../package.json";
import { inTauri } from "./inTauri";
import type { AppCommandId } from "./menuSpec";

const NO_SESSION: SessionState = { path: null, name: "Untitled", dirty: false, draft: false };
const noSubscribe = () => () => {};

/** The window title: a dot marks unsaved changes, like Writer's modified indicator. */
export function windowTitle(state: SessionState): string {
  return `${state.dirty ? "● " : ""}${state.name} — noted`;
}

export interface DocumentApi {
  state: SessionState;
  /** Run a File-menu command. Does nothing until the session is ready. */
  run: (id: AppCommandId) => void;
}

export function useDocument(editor: Editor | null): DocumentApi {
  const [session, setSession] = useState<DocumentSession | null>(null);

  // Create the session once the editor and the file backend are ready.
  useEffect(() => {
    if (!editor) return;
    let cancelled = false;
    let made: DocumentSession | null = null;
    const markChanged = () => made?.markChanged();
    getFileBackend()
      .then((files) => {
        if (cancelled) return;
        made = new DocumentSession(
          {
            getJSON: () => editor.getJSON(),
            // Not an edit: no "changed" mark, and Undo can't take it back.
            loadContent: (content) =>
              editor.chain().setMeta("addToHistory", false).setContent(content, { emitUpdate: false }).run(),
          },
          files,
          `noted ${APP_VERSION}`,
        );
        editor.on("update", markChanged);
        setSession(made);
      })
      .catch((err: unknown) => console.error("Could not set up file access", err));
    return () => {
      cancelled = true;
      editor.off("update", markChanged);
      made?.dispose();
    };
  }, [editor]);

  const state = useSyncExternalStore(
    session ? session.subscribe : noSubscribe,
    session ? session.getSnapshot : () => NO_SESSION,
  );

  // The title shows the file name and an unsaved dot.
  useEffect(() => {
    const title = windowTitle(state);
    document.title = title;
    if (!inTauri()) return;
    import("@tauri-apps/api/window")
      .then(({ getCurrentWindow }) => getCurrentWindow().setTitle(title))
      .catch((err: unknown) => console.warn("Could not set the window title", err));
  }, [state]);

  // Closing the window (red button, ⌘W, Quit) asks first if there are unsaved changes.
  useEffect(() => {
    if (!session) return;
    if (!inTauri()) {
      const warn = (e: BeforeUnloadEvent) => {
        if (session.getSnapshot().dirty) e.preventDefault();
      };
      window.addEventListener("beforeunload", warn);
      return () => window.removeEventListener("beforeunload", warn);
    }
    let unlisten: (() => void) | undefined;
    let gone = false;
    import("@tauri-apps/api/window")
      .then(async ({ getCurrentWindow }) => {
        const win = getCurrentWindow();
        const off = await win.onCloseRequested(async (event) => {
          // Always hold the close, ask, then close for real with destroy().
          event.preventDefault();
          if (await session.confirmDiscard()) await win.destroy();
        });
        if (gone) off();
        else unlisten = off;
      })
      .catch((err: unknown) => console.error("Could not watch for window close", err));
    return () => {
      gone = true;
      unlisten?.();
    };
  }, [session]);

  const run = (id: AppCommandId): void => {
    if (!session) return;
    const done = (promise: Promise<unknown>) =>
      promise.catch((err: unknown) => console.error(`${id} failed`, err));
    switch (id) {
      case "file.new":
        return void done(session.newNote());
      case "file.open":
        return void done(session.open());
      case "file.save":
        return void done(session.save());
      case "file.saveAs":
        return void done(session.saveAs());
      case "app.quit":
        // Closing the window asks about unsaved changes; the app ends with its last window.
        return void done(import("@tauri-apps/api/window").then(({ getCurrentWindow }) => getCurrentWindow().close()));
      case "window.minimize":
        return;
    }
  };

  // In a plain browser there's no native menu, so ⌘S / ⌘O / ⌘N come from here.
  // (In the app, the menu's own accelerators do it; handling both would run twice.)
  useEffect(() => {
    if (inTauri() || !session) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      const id: AppCommandId | null =
        key === "s" ? (e.shiftKey ? "file.saveAs" : "file.save") : key === "o" ? "file.open" : key === "n" ? "file.new" : null;
      if (!id) return;
      e.preventDefault();
      run(id);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  return { state, run };
}
