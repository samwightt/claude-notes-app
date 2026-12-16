export type Action = {
  id: string;
  label: string;
  keys: string[];
  run: () => void;
  enabled?: () => boolean;
  modal?: () => boolean;
  repeat?: boolean;
};

export type Registry = ReturnType<typeof createRegistry>;

export const arrowAndVim = {
  left: ["ArrowLeft", "h"],
  right: ["ArrowRight", "l"],
  up: ["ArrowUp", "k"],
  down: ["ArrowDown", "j"],
};

export function createRegistry() {
  const actions = new Map<string, Action>();
  const listeners = new Set<() => void>();

  function notify() {
    for (const listener of listeners) listener();
  }

  function register(...added: Action[]) {
    for (const action of added) {
      for (const [arrow, vim] of Object.values(arrowAndVim)) {
        if (action.keys.includes(arrow) && !action.keys.includes(vim)) {
          throw new Error(`Action ${action.id} binds ${arrow} without ${vim}`);
        }
      }
    }
    for (const action of added) {
      if (actions.has(action.id)) throw new Error(`Action already registered: ${action.id}`);
    }
    for (const action of added) actions.set(action.id, action);
    notify();
    return () => {
      for (const action of added) {
        if (actions.get(action.id) === action) actions.delete(action.id);
      }
      notify();
    };
  }

  function isEnabled(action: Action) {
    return action.enabled ? action.enabled() : true;
  }

  function list() {
    return [...actions.values()].filter(isEnabled);
  }

  function dispatch(key: string, repeat = false) {
    let candidates = list();
    if (candidates.some((candidate) => candidate.modal?.())) {
      candidates = candidates.filter((candidate) => candidate.modal?.());
    }
    const action = candidates.find((candidate) => candidate.keys.includes(key));
    if (!action) return false;
    if (repeat && !action.repeat) return true;
    action.run();
    return true;
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return { register, list, dispatch, subscribe };
}

export function isTypingTarget(target: EventTarget | null) {
  const element = target as Partial<HTMLElement> | null;
  if (!element || typeof element.tagName !== "string") return false;
  if (element.isContentEditable) return true;
  const tag = element.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select";
}

function activatesNatively(target: EventTarget | null, key: string) {
  const element = target as Partial<HTMLElement> | null;
  if (!element || typeof element.tagName !== "string") return false;
  const tag = element.tagName.toLowerCase();
  if (tag === "button" || tag === "summary") return true;
  if (key === "Enter" && tag === "a" && element.hasAttribute?.("href")) return true;
  return element.getAttribute?.("role") === "button";
}

function normalizeKey(event: KeyboardEvent) {
  return !event.shiftKey && event.key.length === 1 ? event.key.toLowerCase() : event.key;
}

export function handleKeydown(registry: Registry, event: KeyboardEvent) {
  if (event.defaultPrevented) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  if (event.isComposing) return false;
  if (event.shiftKey && event.key.startsWith("Arrow")) return false;
  if (isTypingTarget(event.target)) return false;
  if ((event.key === "Enter" || event.key === " ") && activatesNatively(event.target, event.key)) {
    return false;
  }
  const handled = registry.dispatch(normalizeKey(event), event.repeat);
  if (handled) event.preventDefault();
  return handled;
}

export const registry = createRegistry();
