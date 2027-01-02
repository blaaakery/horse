import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { ACTIONS, type ActionId } from "../editor/actions";
import type { ThemeName } from "../theme/tokens";
import type { AppCommandId } from "./menuSpec";
import type { BuiltMenu } from "./nativeMenu";
import type { RecentApi } from "./useDocument";

import { inTauri } from "./inTauri";
import { isMac } from "../platform";
import { useMenuKeys } from "./useMenuKeys";

async function minimize(): Promise<void> {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().minimize();
}

/**
 * Installs the native menu bar once, and keeps the Appearance checkmark in
 * sync with the theme. Menu clicks are routed to the current editor through
 * refs, so the menu doesn't have to be rebuilt when React re-renders.
 */
export function useAppMenu(
  editor: Editor | null,
  theme: ThemeName,
  setTheme: (t: ThemeName) => void,
  runDocumentCommand: (id: AppCommandId) => void,
  recent: RecentApi,
): void {
  const editorRef = useRef(editor);
  const setThemeRef = useRef(setTheme);
  const commandRef = useRef(runDocumentCommand);
  const recentRef = useRef(recent);
  const menuRef = useRef<Promise<BuiltMenu> | null>(null);
  const initialTheme = useRef(theme);

  useEffect(() => {
    editorRef.current = editor;
    setThemeRef.current = setTheme;
    commandRef.current = runDocumentCommand;
    recentRef.current = recent;
  });

  // They read the refs when called, so one pair lasts.
  const [{ runAction, runCommand }] = useState(() => ({
    runAction: (id: ActionId): void => {
      const e = editorRef.current;
      if (!e || e.isDestroyed) return;
      // In Math Mode the field owns editing: Undo/Redo go to it, ⌘M
      // leaves it, and text formatting (Bold, lists…) does nothing.
      const field = e.storage.inlineMath.modes.active;
      if (field) {
        if (id === "undo" || id === "redo") field.command(id);
        else if (id === "mathMode" || id === "mathLock" || id === "numberEquation") ACTIONS[id].run(e);
        return;
      }
      // A math field outside the page (the command form) keeps its own Undo too.
      const other = document.activeElement;
      if ((id === "undo" || id === "redo") && other?.tagName === "MATH-FIELD") {
        (other as HTMLElement & { executeCommand(c: string): void }).executeCommand(id);
        return;
      }
      ACTIONS[id].run(e);
    },
    runCommand: (id: AppCommandId): void => {
      if (id === "window.minimize") {
        minimize().catch((err: unknown) => console.error("Minimize failed", err));
      } else {
        commandRef.current(id); // File ▸ New / Open / Save / Save As, Quit
      }
    },
  }));

  useMenuKeys(!isMac, runAction, runCommand);

  useEffect(() => {
    if (!inTauri() || menuRef.current) return;
    menuRef.current = import("./nativeMenu").then(({ installAppMenu }) =>
      installAppMenu(
        {
          runAction,
          runCommand,
          openRecent: (path) => recentRef.current.open(path),
          clearRecent: () => recentRef.current.clear(),
          setTheme: (t) => setThemeRef.current(t),
        },
        initialTheme.current,
      ),
    );
    menuRef.current.catch((err: unknown) => console.error("Could not build the menu bar", err));
  }, [runAction, runCommand]);

  useEffect(() => {
    menuRef.current
      ?.then((m) => m.showTheme(theme))
      .catch((err: unknown) => console.warn("Could not update Appearance menu", err));
  }, [theme]);

  // Keep File ▸ Recent Documents in step with the list.
  useEffect(() => {
    const items = recent.entries.map((e, i) => ({ label: recent.labels[i], path: e.path }));
    menuRef.current
      ?.then((m) => m.showRecent(items))
      .catch((err: unknown) => console.warn("Could not update Recent Documents", err));
  }, [recent.entries, recent.labels]);
}
