const keyNames: Record<string, string> = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Escape: "Esc",
  " ": "Space",
};

export function keyName(key: string): string {
  if (key.startsWith("Shift+")) return `Shift+${keyName(key.slice(6))}`;
  return keyNames[key] ?? key;
}
