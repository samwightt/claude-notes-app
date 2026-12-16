export const stack = $state<{ host: HTMLElement | null }>({ host: null });

export function inStack(node: HTMLElement) {
  const host = stack.host;
  if (!host) return;
  host.append(node);
  return () => node.remove();
}
