import { useSyncExternalStore } from "react";
import type { Editor } from "@tiptap/react";
import type { Mode } from "./mathMode";

const textMode = () => (): void => {};

/** The current mode, re-rendering when it changes. "text" until the editor exists. */
export function useMathMode(editor: Editor | null): Mode {
  const store = editor?.storage.inlineMath.modes;
  return useSyncExternalStore(store?.subscribe ?? textMode, store?.getSnapshot ?? (() => "text"));
}

/** Whether the math lock (the Math Lock button, D-030) is on. */
export function useMathLock(editor: Editor | null): boolean {
  const store = editor?.storage.inlineMath.modes;
  return useSyncExternalStore(store?.subscribeLock ?? textMode, store?.getLockSnapshot ?? (() => false));
}
