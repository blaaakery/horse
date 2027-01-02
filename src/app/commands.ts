// The menu commands that act on the editor or the window directly, kept out
// of App.tsx so it stays about layout. (Dialogs are opened by App itself.)
import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { inTauri } from "./inTauri";
import { pageSetup, type Prefs } from "./prefs";
import { isMac } from "../platform";

/** File ▸ Print…: the system's print dialog, with the Page Style's paper and margins. */
export async function printNote(prefs: Prefs): Promise<void> {
  if (!inTauri() || !isMac) return printHere(pageSetup(prefs));
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("print_page", { page: pageSetup(prefs) });
}

/** Print from the web page itself. The paper and margins (in points) go in as CSS. */
function printHere(page: ReturnType<typeof pageSetup>): void {
  const style = document.createElement("style");
  style.textContent = `@page { size: ${page.width}pt ${page.height}pt; margin: ${page.margin}pt; }`;
  document.head.append(style);
  window.addEventListener("afterprint", () => style.remove(), { once: true });
  window.print();
}

/** The window's own full screen, on or off (focus mode turns it on with itself). */
export async function setWindowFullScreen(on: boolean): Promise<void> {
  if (inTauri()) {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    const w = getCurrentWindow();
    if ((await w.isFullscreen()) === on) return;
    await w.setFullscreen(on);
    // macOS hides its menu bar by itself; on Windows the menu is part of the window.
    if (!isMac) await (await import("@tauri-apps/api/core")).invoke("show_menu", { on: !on });
  } else if (on && !document.fullscreenElement) {
    // Browsers only allow this right after a click or key; if refused, focus mode still works in the window.
    await document.documentElement.requestFullscreen().catch(() => undefined);
  } else if (!on && document.fullscreenElement) {
    await document.exitFullscreen();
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
