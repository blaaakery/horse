/**
 * A selected block is draggable, so pressing on a slider and moving would drag
 * the whole graph instead. Refuse drags until the pointer is let go.
 */
export function holdStill(): void {
  const refuse = (e: Event) => e.preventDefault();
  const release = () => {
    document.removeEventListener("dragstart", refuse, true);
    document.removeEventListener("pointerup", release, true);
    document.removeEventListener("pointercancel", release, true);
  };
  document.addEventListener("dragstart", refuse, true);
  document.addEventListener("pointerup", release, true);
  document.addEventListener("pointercancel", release, true);
}
