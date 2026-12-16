export type Toast = { id: number; message: string; kind: "success" | "error" };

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

  #push(kind: Toast["kind"], message: string) {
    const id = this.#nextId++;
    this.items = [...this.items, { id, message, kind }];
    if (kind === "success") setTimeout(() => this.dismiss(id), this.#hideAfter);
    return id;
  }

  success = (message: string) => this.#push("success", message);
  error = (message: string) => this.#push("error", message);
}

export const createToasts = (hideAfter?: number) => new Toasts(hideAfter);

export const toasts = new Toasts();
