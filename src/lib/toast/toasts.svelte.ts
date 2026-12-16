export type ToastAction = { label: string; run: () => void };
export type Toast = {
  id: number;
  message: string;
  kind: "success" | "error";
  action?: ToastAction;
};
export type ToastOptions = { action?: ToastAction; hideAfter?: number };

export class Toasts {
  items = $state<Toast[]>([]);
  #nextId = 1;
  #hideAfter: number;

  constructor(hideAfter = 4000) {
    this.#hideAfter = hideAfter;
  }

  dismiss = (id: number) => {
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

  #push(kind: Toast["kind"], message: string, options: ToastOptions = {}) {
    const id = this.#nextId++;
    this.items = [...this.items, { id, message, kind, action: options.action }];
    if (kind === "success")
      setTimeout(() => this.dismiss(id), options.hideAfter ?? this.#hideAfter);
    return id;
  }

  success = (message: string, options?: ToastOptions) => this.#push("success", message, options);
  error = (message: string) => this.#push("error", message);
}

export const createToasts = (hideAfter?: number) => new Toasts(hideAfter);

export const toasts = new Toasts();
