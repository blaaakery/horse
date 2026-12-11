import { useEffect, useRef } from "react";
import type { Editor } from "@tiptap/react";
import { ACTIONS, type ActionId } from "../editor/actions";
import type { ThemeName } from "../theme/tokens";
import type { AppCommandId } from "./menuSpec";
import type { BuiltMenu } from "./nativeMenu";

const inTauri = () => "__TAURI_INTERNALS__" in window;

async function runCommand(id: AppCommandId): Promise<void> {
  switch (id) {
    case "window.minimize": {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().minimize();
      return;
    }
  }
}

/**
 * Installs the native menu bar once, and keeps the Appearance checkmark in
 * sync with the theme. Menu clicks are routed to the current editor through
 * refs, so the menu doesn't have to be rebuilt when React re-renders.
 */
export function useAppMenu(editor: Editor | null, theme: ThemeName, setTheme: (t: ThemeName) => void): void {
  const editorRef = useRef(editor);
  const setThemeRef = useRef(setTheme);
  const menuRef = useRef<Promise<BuiltMenu> | null>(null);
  const initialTheme = useRef(theme);

  useEffect(() => {
    editorRef.current = editor;
    setThemeRef.current = setTheme;
  });

  useEffect(() => {
    if (!inTauri() || menuRef.current) return;
    menuRef.current = import("./nativeMenu").then(({ installAppMenu }) =>
      installAppMenu(
        {
          runAction: (id: ActionId) => {
            const e = editorRef.current;
            if (!e || e.isDestroyed) return;
            // In Math Mode the field owns editing: Undo/Redo go to it, ⌘M
            // leaves it, and text formatting (Bold, lists…) does nothing.
            const field = e.storage.inlineMath.modes.active;
            if (field) {
              if (id === "undo" || id === "redo") field.command(id);
              else if (id === "mathMode") ACTIONS.mathMode.run(e);
              return;
            }
            ACTIONS[id].run(e);
          },
          runCommand: (id) => {
            runCommand(id).catch((err: unknown) => console.error(`Menu command ${id} failed`, err));
          },
          setTheme: (t) => setThemeRef.current(t),
        },
        initialTheme.current,
      ),
    );
    menuRef.current.catch((err: unknown) => console.error("Could not build the menu bar", err));
  }, []);

  useEffect(() => {
    menuRef.current
      ?.then((m) => m.showTheme(theme))
      .catch((err: unknown) => console.warn("Could not update Appearance menu", err));
  }, [theme]);
}
