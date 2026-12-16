export type ToastAction = { label: string; run: () => void };
export type Toast = {
  id: number;
  message: string;
  kind: "success" | "error";
  count: number;
  action?: ToastAction;
  handled?: boolean;
  live?: () => boolean;
};
export type ToastOptions = { action?: ToastAction; hideAfter?: number };

export type HistoryEntry = Toast & { at: Date };

export const MAX_VISIBLE_TOASTS = 3;
export const MAX_HISTORY = 20;

export class Toasts {
  items = $state<Toast[]>([]);
  history = $state<HistoryEntry[]>([]);
  hasUnreadError = $state(false);
  #nextId = 1;
  #hideAfter: number;
  #timers = new Map<number, ReturnType<typeof setTimeout>>();

  constructor(hideAfter = 4000) {
    this.#hideAfter = hideAfter;
  }

  dismiss = (id: number) => {
    clearTimeout(this.#timers.get(id));
    this.#timers.delete(id);
    this.items = this.items.filter((toast) => toast.id !== id);
  };

  get undoable() {
    return this.items.findLast((toast) => toast.action);
  }

  runAction = (id: number) => {
    const action = this.items.find((toast) => toast.id === id)?.action;
    if (!action) return;
    this.#consume(id);
    action.run();
  };

  #consume(id: number) {
    this.history = this.history.map((e) =>
      e.id === id ? { ...e, action: undefined, handled: true } : e,
    );
    this.dismiss(id);
  }

  markRead = () => {
    this.hasUnreadError = false;
  };

  runHistoryAction = (id: number) => {
    const action = this.history.find((e) => e.id === id)?.action;
    if (!action) return;
    this.#consume(id);
    action.run();
  };

  #record(toast: Toast) {
    const rest = this.history.filter((e) => e.id !== toast.id);
    this.history = [{ ...toast, at: new Date() }, ...rest].slice(0, MAX_HISTORY);
    if (toast.kind === "error") this.hasUnreadError = true;
  }

  #schedule(id: number, kind: Toast["kind"], hideAfter = this.#hideAfter) {
    clearTimeout(this.#timers.get(id));
    if (kind !== "success") return;
    this.#timers.set(
      id,
      setTimeout(() => this.dismiss(id), hideAfter),
    );
  }

  #push(kind: Toast["kind"], message: string, options: ToastOptions = {}) {
    const existing = options.action
      ? undefined
      : this.items.find((t) => !t.action && t.kind === kind && t.message === message);
    if (existing) {
      const merged = { ...existing, count: existing.count + 1 };
      this.items = [...this.items.filter((t) => t !== existing), merged];
      this.#record(merged);
      this.#schedule(existing.id, kind, options.hideAfter);
      return existing.id;
    }
    const id = this.#nextId++;
    const toast: Toast = { id, message, kind, count: 1, action: options.action };
    this.items = [...this.items, toast];
    this.#record(toast);
    this.#schedule(id, kind, options.hideAfter);
    while (this.items.length > MAX_VISIBLE_TOASTS) {
      const victim = this.items.find((t) => !t.action && t.kind === "success") ?? this.items[0];
      this.dismiss(victim.id);
    }
    return id;
  }

  note = (kind: Toast["kind"], message: string, action?: ToastAction, live?: () => boolean) => {
    const id = this.#nextId++;
    this.#record({ id, message, kind, count: 1, action, live });
    return id;
  };

  success = (message: string, options?: ToastOptions) => this.#push("success", message, options);
  error = (message: string) => this.#push("error", message);
}

export const createToasts = (hideAfter?: number) => new Toasts(hideAfter);

export const toasts = new Toasts();
