// The menu commands that act on the editor or the window directly, kept out
// of App.tsx so it stays about layout. (Dialogs are opened by App itself.)
import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { inTauri } from "./inTauri";
import { pageSetup, type Prefs } from "./prefs";

/** File ▸ Print…: the macOS print dialog, with the Page Style's paper and margins. */
export async function printNote(prefs: Prefs): Promise<void> {
  if (!inTauri()) return window.print();
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("print_page", { page: pageSetup(prefs) });
}

/** View ▸ Full Screen. */
export async function toggleFullScreen(): Promise<void> {
  if (inTauri()) {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    const w = getCurrentWindow();
    await w.setFullscreen(!(await w.isFullscreen()));
  } else if (document.fullscreenElement) {
    await document.exitFullscreen();
  } else {
    await document.documentElement.requestFullscreen();
  }
}

/**
 * The LaTeX of the formula you're in (or have selected), for Math ▸ Copy as
 * LaTeX. Null if the caret isn't on a formula.
 */
export function currentLatex(editor: Editor): string | null {
  const field = editor.storage.inlineMath.modes.active;
  if (field) return field.latex();
  const { selection } = editor.state;
  if (selection instanceof NodeSelection && ["inlineMath", "displayMath"].includes(selection.node.type.name)) {
    return String(selection.node.attrs.latex ?? "");
  }
  return null;
}
