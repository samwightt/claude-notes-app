export type SaveStatus = "idle" | "saving" | "saved" | "error" | "empty";
export type FlushResult = "saved" | "empty" | "error";

export const AUTOSAVE_DELAY = 800;
const KEEPALIVE_LIMIT = 16_000;

export function createAutosave(options: {
  initial: string;
  save: (body: string) => Promise<boolean>;
  delay?: number;
}) {
  const delay = options.delay ?? AUTOSAVE_DELAY;
  let draft = options.initial;
  let lastSaved = options.initial;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<FlushResult> | undefined;
  let status = $state<SaveStatus>("idle");

  function cancelTimer() {
    clearTimeout(timer);
    timer = undefined;
  }

  async function drain(): Promise<FlushResult> {
    while (draft !== lastSaved) {
      if (draft.trim() === "") {
        status = "empty";
        return "empty";
      }
      const sending = draft;
      status = "saving";
      if (!(await options.save(sending))) {
        status = "error";
        return "error";
      }
      lastSaved = sending;
    }
    status = "saved";
    return "saved";
  }

  function flush(): Promise<FlushResult> {
    cancelTimer();
    running ??= drain().finally(() => {
      running = undefined;
    });
    return running.then((result) => (draft !== lastSaved && result === "saved" ? flush() : result));
  }

  return {
    get status() {
      return status;
    },
    get dirty() {
      return draft !== lastSaved;
    },
    get saved() {
      return lastSaved;
    },
    change(value: string) {
      draft = value;
      cancelTimer();
      if (draft === lastSaved && !running) {
        status = "idle";
        return;
      }
      timer = setTimeout(() => void flush(), delay);
    },
    flush,
    revert() {
      cancelTimer();
      draft = lastSaved;
      status = "idle";
      return lastSaved;
    },
  };
}

export async function putNoteBody(id: string, body: string) {
  try {
    const response = await fetch(`/api/notes/${id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body }),
      keepalive: body.length < KEEPALIVE_LIMIT,
    });
    return response.ok;
  } catch {
    return false;
  }
}
