/** True when running inside the horse app window (not a plain browser). */
export const inTauri = (): boolean => "__TAURI_INTERNALS__" in window;
