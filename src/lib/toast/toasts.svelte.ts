export type ToastAction = { label: string; run: () => void };
export type Toast = {
  id: number;
  message: string;
  kind: "success" | "error";
  count: number;
  action?: ToastAction;
};
export type ToastOptions = { action?: ToastAction; hideAfter?: number };

export const MAX_VISIBLE_TOASTS = 3;

export class Toasts {
  items = $state<Toast[]>([]);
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
    this.dismiss(id);
    action.run();
  };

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
      this.items = this.items.map((t) => (t === existing ? { ...t, count: t.count + 1 } : t));
      this.#schedule(existing.id, kind, options.hideAfter);
      return existing.id;
    }
    const id = this.#nextId++;
    this.items = [...this.items, { id, message, kind, count: 1, action: options.action }];
    this.#schedule(id, kind, options.hideAfter);
    for (const old of this.items.slice(0, -MAX_VISIBLE_TOASTS)) this.dismiss(old.id);
    return id;
  }

  success = (message: string, options?: ToastOptions) => this.#push("success", message, options);
  error = (message: string) => this.#push("error", message);
}

export const createToasts = (hideAfter?: number) => new Toasts(hideAfter);

export const toasts = new Toasts();
