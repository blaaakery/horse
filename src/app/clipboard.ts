// Copying from a menu item. The native menu isn't a click *inside* the web
// page, so WebKit can refuse navigator.clipboard there; in the app this goes
// through Rust (src-tauri/src/clipboard.rs) instead.
import { inTauri } from "./inTauri";

export async function copyText(text: string): Promise<void> {
  if (!inTauri()) return navigator.clipboard.writeText(text);
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("copy_text", { text });
}

/** Put a PNG on the clipboard, for pasting into other apps. */
export async function copyPng(png: Blob): Promise<void> {
  if (!inTauri()) return navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("copy_png", new Uint8Array(await png.arrayBuffer()));
}
