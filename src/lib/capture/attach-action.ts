export function attachAction<T extends HTMLElement>(
  action: (element: T) => { destroy?: () => void } | void,
) {
  return (element: T) => {
    const result = action(element);
    return () => result?.destroy?.();
  };
}
