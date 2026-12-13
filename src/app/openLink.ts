// Opens a web link in the user's own browser (not inside the app window).
import { inTauri } from "./inTauri";

export async function openLink(url: string): Promise<void> {
  if (inTauri()) {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("open_link", { url });
  } else {
    window.open(url, "_blank", "noopener");
  }
}
