const modifierKeys = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "Dead", "Process"]);

export function captureKey(event: KeyboardEvent) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return null;
  if (modifierKeys.has(event.key)) return null;
  return !event.shiftKey && event.key.length === 1 ? event.key.toLowerCase() : event.key;
}
