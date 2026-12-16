export function createDragTracker(onChange: (active: boolean) => void) {
  let depth = 0;

  function reset() {
    depth = 0;
    onChange(false);
  }

  return {
    enter() {
      depth++;
      onChange(true);
    },
    leave(relatedTarget: EventTarget | null) {
      depth = Math.max(0, depth - 1);
      if (depth === 0 || relatedTarget === null) reset();
    },
    reset,
  };
}
