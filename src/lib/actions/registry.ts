import { actionCatalog, type CatalogAction } from "./catalog.js";

import {
  arrowAndVim,
  keyPairs,
  layers,
  normalizeKey,
  shiftArrowAndVim,
  type Layer,
} from "./keys.js";

export { arrowAndVim, layers, normalizeKey, shiftArrowAndVim, type Layer };

export type Action = {
  id: string;
  label: string;
  keys: string[];
  run: () => void;
  enabled?: () => boolean;
  modal?: () => boolean;
  layer?: Layer;
  allowInInputs?: boolean;
  repeat?: boolean;
};

export type PasteHandler = {
  id: string;
  description: string;
  run: (data: DataTransfer) => boolean;
  enabled?: () => boolean;
};

export type Collision = { key: string; ids: string[] };

function layerRank(action: Action) {
  return layers.indexOf(action.layer ?? "page");
}

export type Registry = ReturnType<typeof createRegistry>;

export function createRegistry(
  options: { onCollision?: (collision: Collision) => void; catalog?: CatalogAction[] } = {},
) {
  const onCollision =
    options.onCollision ??
    ((collision: Collision) =>
      console.error(`Shortcut collision on "${collision.key}": ${collision.ids.join(", ")}`));
  const actions = new Map<string, Action>();
  const known = new Map<string, Action>();
  let overrides: Record<string, string[]> = {};
  const pasteHandlers = new Map<string, PasteHandler>();
  const listeners = new Set<() => void>();

  function notify() {
    for (const listener of listeners) listener();
  }

  function register(...added: Action[]) {
    for (const action of added) {
      for (const [arrow, vim] of keyPairs) {
        if (action.keys.includes(arrow) && !action.keys.includes(vim)) {
          throw new Error(`Action ${action.id} binds ${arrow} without ${vim}`);
        }
      }
    }
    for (const action of added) {
      if (actions.has(action.id)) throw new Error(`Action already registered: ${action.id}`);
    }
    for (const action of added) {
      actions.set(action.id, action);
      known.set(action.id, action);
    }
    reportCollisions();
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

  function withOverride(action: Action): Action {
    const keys = overrides[action.id];
    return keys ? { ...action, keys } : action;
  }

  function list() {
    return [...actions.values()].filter(isEnabled).map(withOverride);
  }

  function knownActions() {
    const result = new Map<string, { id: string; label: string; keys: string[]; layer: Layer }>();
    for (const { id, label, keys, layer } of options.catalog ?? []) {
      result.set(id, { id, label, keys, layer: layer ?? "page" });
    }
    for (const { id, label, keys, layer } of known.values()) {
      if (!result.has(id)) result.set(id, { id, label, keys, layer: layer ?? "page" });
    }
    return [...result.values()];
  }

  function setOverrides(next: Record<string, string[]>) {
    if (JSON.stringify(next) === JSON.stringify(overrides)) return;
    overrides = next;
    reportCollisions();
    notify();
  }

  function find(id: string) {
    const action = actions.get(id);
    return action && withOverride(action);
  }

  function active(typing = false) {
    let candidates = list();
    if (candidates.some((candidate) => candidate.modal?.())) {
      candidates = candidates.filter((candidate) => candidate.modal?.());
    }
    return typing ? candidates.filter((candidate) => candidate.allowInInputs) : candidates;
  }

  function collisions(): Collision[] {
    const result: Collision[] = [];
    const byKey = new Map<string, Action[]>();
    for (const action of active()) {
      for (const key of action.keys) byKey.set(key, [...(byKey.get(key) ?? []), action]);
    }
    for (const [key, bound] of byKey) {
      const top = Math.min(...bound.map(layerRank));
      const clashing = bound.filter((action) => layerRank(action) === top);
      if (clashing.length > 1) result.push({ key, ids: clashing.map((action) => action.id) });
    }
    return result;
  }

  function reportCollisions() {
    for (const collision of collisions()) onCollision(collision);
  }

  function dispatch(key: string, repeat = false, typing = false) {
    const matches = active(typing).filter((candidate) => candidate.keys.includes(key));
    if (matches.length === 0) return false;
    const top = Math.min(...matches.map(layerRank));
    const winners = matches.filter((candidate) => layerRank(candidate) === top);
    if (winners.length > 1) onCollision({ key, ids: winners.map((winner) => winner.id) });
    const action = winners[0];
    if (repeat && !action.repeat) return true;
    action.run();
    return true;
  }

  function registerPaste(...added: PasteHandler[]) {
    for (const handler of added) {
      if (pasteHandlers.has(handler.id)) {
        throw new Error(`Paste handler already registered: ${handler.id}`);
      }
    }
    for (const handler of added) pasteHandlers.set(handler.id, handler);
    return () => {
      for (const handler of added) {
        if (pasteHandlers.get(handler.id) === handler) pasteHandlers.delete(handler.id);
      }
    };
  }

  function dispatchPaste(data: DataTransfer) {
    for (const handler of pasteHandlers.values()) {
      if (handler.enabled && !handler.enabled()) continue;
      if (handler.run(data)) return true;
    }
    return false;
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return {
    register,
    find,
    list,
    known: knownActions,
    setOverrides,
    dispatch,
    registerPaste,
    dispatchPaste,
    collisions,
    subscribe,
  };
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

export function handleKeydown(registry: Registry, event: KeyboardEvent) {
  if (event.defaultPrevented) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  if (event.isComposing) return false;
  const typing = isTypingTarget(event.target);
  if (typing && event.key.length === 1) return false;
  if (
    !typing &&
    (event.key === "Enter" || event.key === " ") &&
    activatesNatively(event.target, event.key)
  ) {
    return false;
  }
  const handled = registry.dispatch(normalizeKey(event), event.repeat, typing);
  if (handled) event.preventDefault();
  return handled;
}

export function handlePaste(registry: Registry, event: ClipboardEvent) {
  if (event.defaultPrevented || !event.clipboardData) return false;
  if (isTypingTarget(event.target)) return false;
  const handled = registry.dispatchPaste(event.clipboardData);
  if (handled) event.preventDefault();
  return handled;
}

export const registry = createRegistry({ catalog: actionCatalog });
