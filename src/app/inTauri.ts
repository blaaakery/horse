/** True when running inside the noted app window (not a plain browser). */
export const inTauri = (): boolean => "__TAURI_INTERNALS__" in window;
